import {
  connectionToken,
  httpBase,
  type ConnectionConfig,
} from "./connection";

async function get<T>(path: string, config?: ConnectionConfig): Promise<T> {
  const res = await fetch(`${httpBase(config)}${path}`, {
    headers: { "X-OpenWorker-Token": connectionToken(config) },
  });
  if (!res.ok) throw new Error(`${path} → HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

export interface Settings {
  model: string;
  models: string[];
  model_labels: Record<string, string>;
  /** model id → context window in tokens. Drives the fill of the context bar. */
  model_context_windows?: Record<string, number>;
}

export interface SessionRow {
  session_id: string;
  title: string;
  agent: string;
  model: string;
  updated_at: string;
  messages: number;
}

/** The persisted transcript is the raw provider-format thread — NOT the UI's item
 *  model. `replay.ts` converts. */
export interface StoredMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | Array<{ type: string; text?: string }> | null;
  tool_call_id?: string;
  tool_calls?: Array<{ id: string; function: { name: string; arguments: string } }>;
  /** Unix SECONDS, stamped by the engine on every appended message. */
  ts?: number;
  _display?: string;
}

export const getSettings = (config?: ConnectionConfig) =>
  get<Settings>("/v1/settings", config);

export const probeConnection = (config: ConnectionConfig) => getSettings(config);

export const getSessions = () =>
  get<{ sessions: SessionRow[] }>("/v1/sessions").then((r) => r.sessions);

export const getMessages = (id: string) =>
  get<{ messages: StoredMessage[] }>(`/v1/sessions/${id}/messages`).then(
    (r) => r.messages,
  );
