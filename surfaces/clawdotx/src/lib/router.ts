import { useEffect, useState } from "react";

/** A two-route router over the URL hash: `#/session/<id>`, or nothing for a fresh one.
 *
 * **Why the hash and not a real path.** A path route needs the host to serve index.html
 * for URLs that aren't files. A dev server does that; the Tauri webview does NOT — it
 * loads from `tauri://localhost` where `/session/<id>` resolves to a missing asset, and
 * that origin also forces `base: "./"`, under which a deep path breaks asset URLs too.
 * The hash never reaches any resolver, so one implementation covers browser and desktop.
 *
 * Cost: the address reads `…:1421/#/session/<id>` rather than `…:1421/session/<id>`.
 *
 * Two routes is also why this is 40 lines instead of a router dependency; it swaps for
 * react-router (in hash mode) the moment nested routes or loaders show up. */
const SESSION_RE = /^#\/session\/([A-Za-z0-9_-]+)\/?$/;

export function sessionIdFromHash(hash = location.hash): string | null {
  return SESSION_RE.exec(hash)?.[1] ?? null;
}

export function sessionHash(id: string): string {
  return `#/session/${encodeURIComponent(id)}`;
}

/** Point the URL at a session without a reload.
 *
 * `replace` is for the session a page load *created*: pushing would leave the bare entry
 * behind it in history, so Back would land on "/" and mint yet another session. */
export function go(id: string, { replace = false } = {}): void {
  const to = sessionHash(id);
  if (location.hash === to) return;
  // Drop any query string: nothing here reads one, and a stray `?…` (a form that once
  // submitted natively, a shared link) would otherwise be carried forward forever.
  const url = location.pathname + to;
  if (replace) history.replaceState(null, "", url);
  else history.pushState(null, "", url);
  // pushState/replaceState don't fire hashchange; tell our own listeners.
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

/** The session id in the address bar, tracking Back/Forward. */
export function useRouteSession(): string | null {
  const [id, setId] = useState(() => sessionIdFromHash());
  useEffect(() => {
    const sync = () => setId(sessionIdFromHash());
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, []);
  return id;
}
