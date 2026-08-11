import { create } from "zustand";
import { getMessages, getSessions, getSettings, type SessionRow } from "./lib/api";
import {
  type Attachment,
  type Decision,
  type Mode,
  type PermissionData,
  type QuestionData,
  type ServerEvent,
} from "./lib/protocol";
import {
  activateConnection,
  connectionConfig,
  friendlyConnectionError,
  initializeConnection,
  type ConnectionConfig,
} from "./lib/connection";
import { itemsFromMessages } from "./lib/replay";
import { Session, type Status } from "./lib/session";
import { addTurn, emptyUsage, type Usage } from "./lib/usage";
import { pickThinkingWord } from "./lib/thinking";
import { uuid } from "./lib/uuid";
import { go, sessionIdFromHash } from "./lib/router";

// The transcript is a flat list of render-ready items. Engine events mutate the TAIL:
// `assistant_delta` appends into the item it already created rather than pushing a new
// one. The same shape is produced by replay.ts when a session is reopened.
export type Item =
  | { kind: "user"; text: string }
  | {
      kind: "assistant";
      text: string;
      streaming: boolean;
      /** When the reply landed (epoch ms). Set on finalize, or restored from the
       *  persisted `ts` on replay. */
      at?: number;
      /** Wall time + tokens for the round-trip that produced this reply. Absent while
       *  streaming, and absent afterwards when the provider reported no usage. */
      meta?: { ms: number; input: number; output: number };
    }
  | { kind: "tool"; name: string; status: ToolStatus; preview?: string }
  | { kind: "notice"; tone: "error" | "info"; text: string };

export type ToolStatus = "running" | "ok" | "error" | "interrupted";

interface State {
  status: Status;
  items: Item[];
  running: boolean;
  /** Live thinking text for the current turn (reasoning_delta); cleared per turn. */
  reasoning: string;
  /** The word the waiting strip shows — fixed for the turn so it doesn't reshuffle. */
  thinkingWord: string;
  /** epoch ms when the current round-trip began; 0 when idle. */
  turnStartedAt: number;
  approval: PermissionData | null;
  question: QuestionData | null;
  model: string;
  models: string[];
  labels: Record<string, string>;
  contextWindows: Record<string, number>;
  usage: Usage;
  sessions: SessionRow[];
  sessionId: string;
  mode: Mode;
  connection: ConnectionConfig;
  connectionError: string;
  /** False until boot() has finished claiming the initial route. */
  booted: boolean;
  boot: () => Promise<void>;
  reconnect: (config: ConnectionConfig, persist?: boolean) => Promise<boolean>;
  newSession: (opts?: { push?: boolean }) => void;
  openSession: (id: string, opts?: { push?: boolean }) => Promise<void>;
  syncRoute: (id: string | null) => Promise<void>;
  send: (text: string, attachments?: Attachment[]) => void;
  decide: (d: Decision) => void;
  answer: (a: string) => void;
  interrupt: () => void;
  setModel: (m: string) => void;
  setMode: (m: Mode) => void;
}

let session: Session | null = null;

export const useStore = create<State>((set, get) => ({
  status: { state: "idle" },
  items: [],
  running: false,
  reasoning: "",
  thinkingWord: pickThinkingWord(),
  turnStartedAt: 0,
  approval: null,
  question: null,
  model: "",
  models: [],
  labels: {},
  contextWindows: {},
  usage: emptyUsage(),
  sessions: [],
  sessionId: "",
  mode: "interactive",
  connection: connectionConfig(),
  connectionError: "",
  booted: false,

  boot: async () => {
    const config = await initializeConnection();
    set({ connection: config });
    await establishConnection(set, get);
  },

  reconnect: async (config, persist = false) => {
    const active = activateConnection(config, persist);
    set({ connection: active });
    return establishConnection(set, get);
  },

  // Back/Forward changed the URL — follow it without touching history again.
  // Route changes AFTER boot. Guarding on `booted` (not on a ref the component sets
  // when it *starts* booting) is what keeps this from opening a socket that boot's own
  // openSession immediately closes — that teardown surfaced as a 1006 flash on load.
  syncRoute: async (id) => {
    if (!get().booted || id === get().sessionId) return;
    if (id) await get().openSession(id, { push: false });
    else get().newSession({ push: false });
  },

  newSession: (opts) => {
    session?.close();
    const id = uuid();
    // replace, not push: the "/" this page loaded on would otherwise sit in history and
    // Back would mint yet another session.
    if (opts?.push !== false) go(id, { replace: !sessionIdFromHash() });
    set({ sessionId: id, items: [], approval: null, question: null, running: false, usage: emptyUsage() });
    session = new Session(
      id,
      (e) => apply(e, set),
      (status) => set({ status, connectionError: statusDetail(status) }),
    );
    session.connect("cowork");
  },

  // Reopening rebuilds the transcript from the persisted thread, then attaches a live
  // socket to the SAME session id — so an in-flight background turn keeps streaming here.
  openSession: async (id, opts) => {
    session?.close();
    if (opts?.push !== false) go(id);
    set({ sessionId: id, items: [], approval: null, question: null, running: false, usage: emptyUsage() });
    try {
      set({ items: itemsFromMessages(await getMessages(id)) });
    } catch (e) {
      set({ items: [{ kind: "notice", tone: "error", text: String(e) }] });
    }
    session = new Session(
      id,
      (e) => apply(e, set),
      (status) => set({ status, connectionError: statusDetail(status) }),
    );
    session.connect("cowork");
  },

  send: (text, attachments) => {
    if ((!text.trim() && !attachments?.length) || get().running) return;
    const label = attachments?.length
      ? `${text}${text ? "\n" : ""}[${attachments.length} 个附件]`
      : text;
    set((s) => ({
      items: [...s.items, { kind: "user", text: label }],
      running: true,
      reasoning: "",
      thinkingWord: pickThinkingWord(),
      turnStartedAt: Date.now(),
    }));
    session?.send({
      type: "user_message",
      text,
      model: get().model,
      ...(attachments?.length ? { attachments } : {}),
    });
  },

  // The engine is parked on `await approver(...)` until this lands.
  decide: (decision) => {
    set({ approval: null });
    session?.send({ type: "approval", decision });
  },

  answer: (a) => {
    set({ question: null });
    session?.send({ type: "question_response", answer: a });
  },

  interrupt: () => session?.send({ type: "interrupt" }),

  setModel: (model) => {
    set({ model });
    session?.send({ type: "set_model", model });
  },

  // The server silently ignores an unknown mode, so the optimistic local update is
  // corrected by the next `ready` if it was ever rejected.
  setMode: (mode) => {
    set({ mode });
    session?.send({ type: "set_mode", mode });
  },
}));

type Set = (fn: (s: State) => Partial<State>) => void;

async function establishConnection(
  set: Set,
  get: () => State,
): Promise<boolean> {
  session?.close();
  session = null;
  set(() => ({
    status: { state: "connecting" },
    connectionError: "",
    booted: false,
    running: false,
    approval: null,
    question: null,
  }));

  try {
    const [settings, rows] = await Promise.all([getSettings(), getSessions()]);
    set(() => ({
      model: settings.model,
      models: settings.models,
      labels: settings.model_labels,
      contextWindows: settings.model_context_windows ?? {},
      sessions: rows,
    }));

    const routed = sessionIdFromHash();
    if (routed) await get().openSession(routed, { push: false });
    else get().newSession();
    set(() => ({ booted: true }));
    return true;
  } catch (error) {
    const detail = friendlyConnectionError(error);
    set(() => ({
      status: { state: "error", detail },
      connectionError: detail,
      booted: true,
    }));
    return false;
  }
}

function statusDetail(status: Status): string {
  return "detail" in status ? status.detail : "";
}

/** One event → one transcript mutation. */
function apply(e: ServerEvent, set: Set): void {
  switch (e.type) {
    case "ready":
      set(() => ({
        status: { state: "ready" },
        connectionError: "",
        model: e.data.model,
        mode: e.data.mode as Mode,
      }));
      return;

    case "turn_start":
      set(() => ({
        running: true,
        reasoning: "",
        thinkingWord: pickThinkingWord(),
        turnStartedAt: Date.now(),
      }));
      return;

    case "reasoning_delta":
      set((s) => ({ reasoning: s.reasoning + e.data.text }));
      return;

    case "assistant_delta":
      set((s) => ({ items: appendDelta(s.items, e.data.text) }));
      return;

    // Carries the FULL text; replace the streamed buffer rather than append, or a
    // provider that both streams and returns text renders it twice.
    case "assistant_message":
      set((s) => ({
        items: finalizeAssistant(s.items, e.data.text, {
          ms: s.turnStartedAt ? Date.now() - s.turnStartedAt : 0,
          usage: e.data.usage,
        }),
        usage: addTurn(s.usage, e.data),
        reasoning: "",
        // A tool-calling turn keeps going; time the NEXT round-trip from here.
        turnStartedAt: Date.now(),
      }));
      return;

    case "permission_required":
      set(() => ({ approval: e.data }));
      return;

    case "tool_started":
      set((s) => ({
        items: [...s.items, { kind: "tool", name: e.data.name, status: "running" }],
      }));
      return;

    case "tool_finished":
      set((s) => ({
        items: closeTool(s.items, e.data.name, toolStatus(e.data.status), e.data.result_preview),
      }));
      return;

    // Refresh the sidebar here: the session row is created on the server at
    // turn_start, so it only becomes listable once a turn has actually run.
    case "turn_done":
      // Clear any prompt that never got answered — an interrupt or a provider error
      // ends the turn without resolving it, and a stale card would block the composer.
      set(() => ({ running: false, approval: null, question: null }));
      void getSessions()
        .then((sessions) => set(() => ({ sessions })))
        .catch(() => {});
      return;

    // Not a provider failure: no retry affordance, and it must not flush the
    // in-progress assistant bubble.
    // The message never reached the engine. Two corrections matter: drop the optimistic
    // user bubble (it is not part of the conversation), and trust the server over our own
    // `running` flag — a rejection for "already running" proves a turn IS in flight,
    // however the two got out of sync.
    case "input_rejected": {
      const busy = e.data.error.includes("already running a turn");
      set((s) => {
        const items = [...s.items];
        if (busy && items.at(-1)?.kind === "user") items.pop();
        items.push({
          kind: "notice",
          tone: "error",
          text: friendlyRejection(e.data.error),
        });
        return busy ? { items, running: true } : { items };
      });
      return;
    }

    case "error":
      set((s) => ({
        items: [...s.items, { kind: "notice", tone: "error", text: e.data.error }],
      }));
      return;

    case "interrupted":
      set((s) => ({
        items: [...s.items, { kind: "notice", tone: "info", text: "已停止" }],
        approval: null,
        question: null,
      }));
      return;

    case "compacted":
      set((s) => ({ items: [...s.items, { kind: "notice", tone: "info", text: e.data.text }] }));
      return;

    case "model_changed":
      set(() => ({ model: e.data.model }));
      return;

    case "question_requested":
      set(() => ({ question: e.data }));
      return;

    // These BLOCK the engine until answered. Not implemented yet — surface them loudly
    // rather than leaving the turn silently hung.
    case "plan_proposed":
    case "directory_requested":
      set((s) => ({
        items: [
          ...s.items,
          {
            kind: "notice",
            tone: "info",
            text: `agent 在等 ${e.type} 响应，本版尚未实现 — 请点停止`,
          },
        ],
      }));
      return;

    default:
      // turn_start / tool_proposed / iteration_end / turn_end / reasoning_delta /
      // compacting — no transcript effect here.
      return;
  }
}

/** The server rejects in English and in its own vocabulary ("turn"). */
function friendlyRejection(raw: string): string {
  if (raw.includes("already running a turn")) {
    return "上一条还在跑，等它结束或先点停止。";
  }
  return raw;
}

function appendDelta(items: Item[], text: string): Item[] {
  const last = items[items.length - 1];
  if (last?.kind === "assistant" && last.streaming) {
    return [...items.slice(0, -1), { ...last, text: last.text + text }];
  }
  return [...items, { kind: "assistant", text, streaming: true }];
}

function finalizeAssistant(
  items: Item[],
  text: string | null,
  stats: { ms: number; usage?: { input: number; output: number } },
): Item[] {
  const meta = stats.usage
    ? { ms: stats.ms, input: stats.usage.input, output: stats.usage.output }
    : undefined;
  const at = Date.now();
  const last = items[items.length - 1];
  if (last?.kind === "assistant" && last.streaming) {
    return [
      ...items.slice(0, -1),
      { kind: "assistant", text: text ?? last.text, streaming: false, at, meta },
    ];
  }
  // Non-streaming provider, or a tool-calls-only turn (text is null).
  return text
    ? [...items, { kind: "assistant", text, streaming: false, at, meta }]
    : items;
}

function closeTool(
  items: Item[],
  name: string,
  status: ToolStatus,
  preview?: string,
): Item[] {
  const i = items.findLastIndex(
    (t) => t.kind === "tool" && t.name === name && t.status === "running",
  );
  if (i < 0) return items;
  const next = [...items];
  next[i] = { kind: "tool", name, status, preview };
  return next;
}

function toolStatus(raw: string): ToolStatus {
  if (raw === "interrupted") return "interrupted";
  return raw === "ok" || raw === "success" ? "ok" : "error";
}
