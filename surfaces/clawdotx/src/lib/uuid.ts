/** A v4 UUID that works outside a secure context.
 *
 * `crypto.randomUUID()` is secure-context-only: it exists on `https://` and on
 * `localhost`, but NOT on a plain-http LAN/Tailscale address — which is exactly how
 * this surface is served. Calling it there throws, so anything downstream (opening the
 * session socket) never runs.
 *
 * `crypto.getRandomValues` has no such restriction, so it carries the normal path;
 * Math.random is a last resort for exotic embedded webviews. Session ids only need to
 * be unique, not unguessable — the API is gated by the launch token, not by this id. */
export function uuid(): string {
  const c = globalThis.crypto;
  if (typeof c?.randomUUID === "function") return c.randomUUID();

  const bytes = new Uint8Array(16);
  if (typeof c?.getRandomValues === "function") {
    c.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant 10x

  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0"));
  return [
    hex.slice(0, 4).join(""),
    hex.slice(4, 6).join(""),
    hex.slice(6, 8).join(""),
    hex.slice(8, 10).join(""),
    hex.slice(10, 16).join(""),
  ].join("-");
}
