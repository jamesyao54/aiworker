import type { ClientMessage, ServerEvent } from "./protocol";
import { connectionToken, wsBase } from "./connection";

/** One live session socket.
 *
 * Auth rides the WebSocket subprotocol (`["openworker", <token>]`) — a browser
 * cannot set headers on a WS handshake, so this is the only channel available.
 * The server rejects a bad token or a disallowed Origin with close code 1008
 * *before* accepting, which is why a 1008 is reported distinctly here. */
export class Session {
  private ws: WebSocket | null = null;
  /** Set by close(): a socket we tore down on purpose must not report a status. Closing
   *  mid-handshake yields code 1006 ("abnormal"), which is indistinguishable from a real
   *  drop — every session switch would otherwise flash a connection error. */
  private closing = false;

  constructor(
    readonly id: string,
    private readonly onEvent: (e: ServerEvent) => void,
    private readonly onStatus: (s: Status) => void,
  ) {}

  connect(agent = "cowork"): void {
    const t = connectionToken();
    const url = `${wsBase()}/ws/session/${this.id}?agent=${encodeURIComponent(agent)}`;
    const ws = t ? new WebSocket(url, ["openworker", t]) : new WebSocket(url);
    this.ws = ws;
    this.onStatus({ state: "connecting" });

    ws.onmessage = (ev) => {
      let parsed: ServerEvent;
      try {
        parsed = JSON.parse(ev.data as string);
      } catch {
        return; // the server only ever sends JSON; ignore anything else
      }
      this.onEvent(parsed);
    };
    ws.onerror = () => {
      if (!this.closing) this.onStatus({ state: "error", detail: "socket error" });
    };
    ws.onclose = (ev) => {
      if (this.closing) return;
      this.onStatus(
        ev.code === 1008
          ? { state: "rejected", detail: "token 或 Origin 被服务端拒绝 (1008)" }
          : { state: "closed", detail: `连接已断开 (${ev.code})` },
      );
    };
  }

  send(msg: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  close(): void {
    this.closing = true;
    this.ws?.close();
    this.ws = null;
  }
}

export type Status =
  | { state: "idle" }
  | { state: "connecting" }
  | { state: "ready" }
  | { state: "closed"; detail: string }
  | { state: "rejected"; detail: string }
  | { state: "error"; detail: string };
