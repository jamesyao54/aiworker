# clawdotX

The product. A browser client for the local OpenWorker agent server, built to be iterated
on independently of `surfaces/gui` (React 18 + Tauri, upstream, being retired).

React 19 · Vite · Tailwind 4 · zustand · shadcn (`style: base-nova`, lucide icons).
Path alias `@/*` → `src/*`.

## Run it

Needs the backend up first — it mints the token this surface reads.

```bash
.venv/bin/openworker-server --cwd ~/some/project --port 8765
```

```bash
npm run dev
```

Dev server is on **1421** with `strictPort` (the upstream GUI owns 1420), host `0.0.0.0`
so a LAN/Tailscale address works. No tests and no CI — `npm run typecheck` is the whole
verification story, so run it.

```bash
npm run typecheck && npm run build
```

## Shape

```
src/
  store.ts          zustand — ALL state and the server-event reducer. The center of gravity.
  App.tsx           layout: Sidebar | Transcript + ApprovalCard + QuestionCard + Composer
  lib/
    protocol.ts     hand-written mirror of the server's event + message types
    session.ts      one live WebSocket, auth via subprotocol
    api.ts          the 3 REST calls (settings, sessions, messages)
    replay.ts       persisted provider-format messages → the same Item[] the live path builds
    router.ts       hash router, 2 routes
    usage.ts thinking.ts thinkingTags.ts time.ts uuid.ts utils.ts
  components/       app components; components/ui/ is vendored shadcn (own but rarely read)
```

## The things that will bite you

**Two data paths, one `Item[]`.** A live turn arrives as engine events and mutates the
tail of `items` (`assistant_delta` appends into the item it already created). A reload
arrives as provider-format messages and goes through `replay.ts`. Both must land on the
identical shape — this is the seam where a chat client usually breaks, which is why replay
is isolated in its own file. Change the `Item` union and you have changed both paths.

**`protocol.ts` is a hand mirror, not codegen.** Truth lives in `coworker/events.py`
(`EventType`) and the `ws_session` inbound `kind ==` chain in `coworker/server/app.py`
(~line 1940). Nothing enforces agreement. When you touch either side, touch both.

**Two inbound kinds are unimplemented.** The server accepts 9; we send 7.
`directory_response` and `plan_response` are missing, so `directory_requested` /
`plan_proposed` block the engine forever. `store.ts:336` renders a loud notice instead of
hanging silently — that's a placeholder, not a fix. Implement both, or remove the tools
that raise them (`request_directory_tool`, `propose_plan_tool` in `coworker/agent.py`).

**Auth is per page load, and the token is per server start.** `openworker-server` mints a
fresh token every boot and deletes it on exit, so nothing may bake one in.
`loadToken()` fetches `/__token` — a **dev-only** Vite middleware (`vite.config.ts`) that
re-reads the file per request. It has no production equivalent; packaging clawdotX means
solving token delivery, not copying this.

The token reaches any browser that can load the page. Serve on a trusted network only.

**The WS carries auth in the subprotocol** (`["openworker", <token>]`) because a browser
cannot set headers on a WS handshake. A bad token or a disallowed Origin closes with
**1008 before accept** — `session.ts` reports that distinctly, and `_BASE_ORIGIN_PATTERN`
in `app.py` is what to change if clawdotX moves to a new origin.

**Close code 1006 is ambiguous.** Tearing down a socket mid-handshake looks exactly like a
real drop, so `Session.closing` suppresses status on deliberate closes. Without it every
session switch flashes a connection error.

**Hash routing is deliberate** (`#/session/<id>`). A path route needs the host to serve
index.html for non-file URLs; the Tauri webview does not, and its origin forces
`base: "./"`, under which a deep path breaks asset URLs. One implementation covers browser
and desktop. Cost is the `#` in the address bar. It swaps for react-router (hash mode) the
day nested routes appear.

**`crypto.randomUUID` is secure-context-only** and throws on a plain-http LAN address —
which is how this surface gets served. `lib/uuid.ts` falls back to `getRandomValues`.

**`apiHost()` derives from `location.hostname`, never `127.0.0.1`.** Hardcoding loopback
would point at the *viewer's* machine when the page is opened over the LAN.

## Conventions

- `strict` TS plus `noUnusedLocals` / `noUnusedParameters` — an unused import fails the
  typecheck, which is the only gate this surface has.
- **UI strings are Chinese; code, comments and identifiers are English.** Keep that split.
- Comments explain *why*, and name the constraint that forced the code. The existing ones
  are the house style — match their density, and don't strip them when refactoring.
- `SidebarProvider` must wrap the tree: every shadcn Sidebar part calls `useSidebar()`,
  which **throws** without it, taking down the whole app rather than just the rail.
- Colour: coral (`--color-brand` `#ED5537`) is the only saturated colour in the interface
  and marks what the user acts on or must attend to. Nothing decorative wears it, or it
  stops meaning anything. Everything else is the blue-grey ramp. Two token families in
  `index.css` stay unmerged on purpose — `--color-*` are our brand roles, the semantic set
  (`--background`, `--primary`, `--ring`, …) is what shadcn expects, mapped via
  `@theme inline`.
- New shadcn components land in `components/ui/` and are marked `linguist-vendored` in
  `.gitattributes`. We own them but rarely read them.

## Not built yet

Approvals, ask_user, attachments, model + mode pickers, interrupt, history replay, session
switching and per-reply usage all work. Missing: directory/plan responses (above), skills,
memory, connectors, inbox, artifacts, roots management, and any desktop packaging — the
Tauri shell for this surface does not exist. `base: "./"` and hash routing are already in
place for it.
