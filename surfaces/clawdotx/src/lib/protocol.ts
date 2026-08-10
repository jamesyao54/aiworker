// The OpenWorker session protocol, as this surface consumes it.
//
// Server side: coworker/server/app.py (ws_session) + coworker/events.py (EventType).
// Inbound  = client → server, 9 kinds.
// Outbound = server → client: 17 engine events, verbatim, plus 5 the server synthesizes.

export const API_PORT = "8765";

/** The page is served from the mini; the API lives on the same host, different port.
 *  Deriving from location.hostname is what makes a LAN/Tailscale address work — a
 *  hardcoded 127.0.0.1 would point at the *viewer's* machine. */
function apiHost(): string {
  const env = (import.meta as any).env;
  return env?.VITE_OW_HOST || window.location.hostname || "127.0.0.1";
}

function apiPort(): string {
  return (import.meta as any).env?.VITE_OW_PORT || API_PORT;
}

export const httpBase = () => `http://${apiHost()}:${apiPort()}`;
export const wsBase = () => `ws://${apiHost()}:${apiPort()}`;

let cachedToken = "";

/** Fetch the launch token once per page load from the dev server's `/__token`
 *  endpoint, which re-reads the file. Must be awaited before any API call —
 *  `boot()` does this first. */
export async function loadToken(): Promise<string> {
  const env = (import.meta as any).env;
  if (env?.VITE_OW_TOKEN) return (cachedToken = env.VITE_OW_TOKEN);
  try {
    const res = await fetch("/__token", { cache: "no-store" });
    if (res.ok) cachedToken = (await res.text()).trim();
  } catch {
    // Dev server unreachable; requests will 401 and the UI says so.
  }
  return cachedToken;
}

export function token(): string {
  return cachedToken;
}

// ---- outbound (server → client) ----------------------------------------------

export type ServerEvent =
  // synthesized by app.py
  | { type: "ready"; data: ReadyData }
  | { type: "turn_done"; data: Record<string, never> }
  | { type: "input_rejected"; data: { error: string } }
  | { type: "model_changed"; data: { model: string; text: string } }
  | { type: "question_requested"; data: QuestionData }
  // yielded by the engine
  | { type: "turn_start"; data: { input: unknown } }
  | { type: "assistant_delta"; data: { text: string } }
  | { type: "reasoning_delta"; data: { text: string } }
  | { type: "assistant_message"; data: AssistantMessageData }
  | { type: "tool_proposed"; data: { name: string; arguments: unknown } }
  | { type: "permission_required"; data: PermissionData }
  | { type: "directory_requested"; data: { reason: string; path: string } }
  | { type: "plan_proposed"; data: { plan: unknown } }
  | { type: "tool_started"; data: { name: string } }
  | { type: "tool_finished"; data: ToolFinishedData }
  | { type: "iteration_end"; data: { iteration: number } }
  | { type: "turn_end"; data: { status: string; iterations: number } }
  | { type: "error"; data: { error: string; error_type?: string } }
  | { type: "interrupted"; data: { iterations: number } }
  | { type: "compacting"; data: Record<string, never> }
  | { type: "compacted"; data: { text: string } };

export interface ReadyData {
  session_id: string;
  agent: string;
  model: string;
  mode: string;
  workspace: string | null;
}

export interface AssistantMessageData {
  text: string | null;
  tool_calls: string[];
  reasoning?: string;
  /** Absent when the backend didn't report usage (some compat servers) — never guessed. */
  usage?: {
    model: string;
    input: number;
    output: number;
    cache_read: number;
    cache_write: number;
  };
}

export interface PermissionData {
  name: string;
  arguments: Record<string, unknown>;
  reason: string;
  category?: string;
}

export interface ToolFinishedData {
  name: string;
  status: string;
  result_preview?: string;
  standing_rule?: string;
}

/** An option is a bare string OR the canonical dict form (tools/ask.py). The LABEL is
 *  the answer value everywhere — buttons, pills, resolutions. */
export type AskOption =
  | string
  | { label: string; description?: string; recommended?: boolean; preview?: string };

export const optionLabel = (o: AskOption): string =>
  typeof o === "string" ? o : o.label;

export interface AskQuestion {
  question: string;
  header?: string;
  options: AskOption[];
  allow_text: boolean;
  multi: boolean;
}

/** `question_requested` payload. A GROUPED ask fills `questions` and also mirrors its
 *  first entry into the flat fields, so a surface that only understands one question
 *  still degrades sensibly. We render the group when it is present. */
export interface QuestionData {
  question: string;
  options?: AskOption[];
  allow_text?: boolean;
  multi?: boolean;
  header?: string;
  questions?: AskQuestion[];
}

/** Approval vocabulary. The engine knows 4; the server also accepts `allow` /
 *  `always` / `always_task` (manager.approval_outcome). Anything unrecognized
 *  is treated as deny, so never invent a value. */
export type Decision = "once" | "always_tool" | "always_command" | "deny";

// ---- inbound (client → server) -----------------------------------------------

/** Server caps (app.py): 8 files, 15 MB total, 200k chars per text file. */
export type Attachment =
  | { kind: "image"; data_url: string; name?: string; mime?: string }
  | { kind: "pdf"; data_url: string; name?: string; mime?: string }
  | { kind: "text"; text: string; name?: string; mime?: string };

export const MAX_ATTACHMENTS = 8;
export const MAX_ATTACHMENT_BYTES = 15_000_000;

/** Permission modes, in the order the picker offers them — least to most authority. */
export type Mode = "discuss" | "plan" | "interactive" | "custom" | "auto";

export const MODES: Array<{ id: Mode; label: string; hint: string }> = [
  { id: "discuss", label: "只读", hint: "只看不改，也不做计划" },
  { id: "plan", label: "计划", hint: "先探查并提交计划，批准后才执行" },
  { id: "interactive", label: "交互", hint: "每个有后果的操作都问你（默认）" },
  { id: "custom", label: "自定义", hint: "交互模式 + 放行配置里的 auto_allow" },
  { id: "auto", label: "自动", hint: "全部放行，不再询问" },
];

export type ClientMessage =
  | { type: "user_message"; text: string; model?: string; attachments?: Attachment[] }
  | { type: "approval"; decision: Decision }
  | { type: "question_response"; answer: string }
  | { type: "interrupt" }
  | { type: "retry" }
  | { type: "set_mode"; mode: Mode }
  | { type: "set_model"; model: string };
