export interface ConnectionConfig {
  host: string;
  port: string;
  token: string;
}

const STORAGE_KEY = "clawdotx.connection.v1";
const DEFAULT_PORT = "8765";
const DEFAULT_HOST = "100.101.186.112";

function envValue(name: "VITE_OW_HOST" | "VITE_OW_PORT" | "VITE_OW_TOKEN"): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return env?.[name]?.trim() ?? "";
}

function defaultConfig(): ConnectionConfig {
  return {
    host: envValue("VITE_OW_HOST") || DEFAULT_HOST,
    port: envValue("VITE_OW_PORT") || DEFAULT_PORT,
    token: envValue("VITE_OW_TOKEN"),
  };
}

function storedConfig(): ConnectionConfig | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<ConnectionConfig>;
    if (typeof value.host !== "string" || typeof value.port !== "string") return null;
    return normalizeConnectionConfig({
      host: value.host,
      port: value.port,
      token: typeof value.token === "string" ? value.token : "",
    });
  } catch {
    return null;
  }
}

let current = storedConfig() ?? defaultConfig();

export function connectionConfig(): ConnectionConfig {
  return { ...current };
}

export async function initializeConnection(): Promise<ConnectionConfig> {
  const saved = storedConfig();
  current = saved ?? defaultConfig();

  // Local development keeps the launch token in a file exposed through Vite's
  // dev-only /__token endpoint. A user-saved or VITE_OW_TOKEN value always wins.
  if (!current.token) {
    try {
      const response = await fetch("/__token", { cache: "no-store" });
      if (response.ok) current = { ...current, token: (await response.text()).trim() };
    } catch {
      // The connection attempt below turns an absent token into a useful status.
    }
  }
  return connectionConfig();
}

export function activateConnection(config: ConnectionConfig, persist = false): ConnectionConfig {
  current = normalizeConnectionConfig(config);
  if (persist) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  }
  return connectionConfig();
}

export function normalizeConnectionConfig(config: ConnectionConfig): ConnectionConfig {
  let host = config.host.trim();
  if (/^https?:\/\//i.test(host)) {
    try {
      host = new URL(host).hostname;
    } catch {
      // Validation below reports the original invalid address clearly.
    }
  } else {
    host = host.replace(/^\/\//, "").split("/")[0] ?? "";
    if (/^[^:]+:\d+$/.test(host)) host = host.slice(0, host.lastIndexOf(":"));
  }
  return { host, port: config.port.trim(), token: config.token.trim() };
}

export function validateConnectionConfig(config: ConnectionConfig): string | null {
  const normalized = normalizeConnectionConfig(config);
  if (!normalized.host) return "请输入有效的 Host";
  if (/\s/.test(normalized.host)) return "Host 不能包含空格";
  const port = Number(normalized.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return "Port 必须是 1–65535 之间的整数";
  }
  return null;
}

export function httpBase(config: ConnectionConfig = current): string {
  const normalized = normalizeConnectionConfig(config);
  return `http://${hostForUrl(normalized.host)}:${normalized.port}`;
}

export function wsBase(config: ConnectionConfig = current): string {
  const normalized = normalizeConnectionConfig(config);
  return `ws://${hostForUrl(normalized.host)}:${normalized.port}`;
}

export function connectionToken(config: ConnectionConfig = current): string {
  return config.token;
}

export function friendlyConnectionError(
  error: unknown,
  config: ConnectionConfig = current,
): string {
  const message = error instanceof Error ? error.message : String(error);
  if (error instanceof TypeError || /failed to fetch|networkerror/i.test(message)) {
    return `无法访问 ${httpBase(config)}。请检查 Host、Port、网络，以及服务端是否允许当前页面 ${window.location.origin} 访问。`;
  }
  if (/HTTP 401/.test(message)) return "Token 无效或已过期，请更新后重试。";
  if (/HTTP 403/.test(message)) return "服务端拒绝了当前页面或账号权限。";
  if (/timeout|aborted/i.test(message)) return `连接 ${httpBase(config)} 超时。`;
  return message;
}

function hostForUrl(host: string): string {
  return host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
}
