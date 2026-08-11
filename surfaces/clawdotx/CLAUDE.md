# clawdotX

The product. A browser client for the local OpenWorker agent server, built to be iterated
on independently of `surfaces/gui` (React 18 + Tauri, upstream, being retired).

This is the canonical frontend guide shared by Claude Code and Codex. Codex owns frontend
writes. Claude may read this directory to verify server compatibility but does not edit it from
a server task unless the user explicitly assigns a cross-boundary change.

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

For the macOS desktop shell, install Rust once and then run:

```bash
npm run desktop:dev
```

This starts Vite on 1421 and opens the Tauri WebView with hot reload. Debug builds expose the
Web Inspector. `npm run desktop:build:debug` produces a local development `.app`; use
`npm run desktop:build` for the release bundle.

## Shape

```
src/
  store.ts          zustand — ALL state and the server-event reducer. The center of gravity.
  App.tsx           layout: Sidebar | Transcript + ApprovalCard + QuestionCard + Composer
  lib/
    protocol.ts     hand-written mirror of the server's event + message types
    connection.ts   runtime host / port / token config, persisted in browser storage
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

**`protocol.ts` is a hand mirror, not codegen.** Read
`../../docs/contracts/clawdotx-server.md` for the canonical transport, authentication, event,
message, mode, approval, attachment, and known-gap contract. When the server contract moves,
Codex updates the TypeScript mirror, reducer, and UI after Claude lands the server change;
frontend work does not edit Python to force agreement.

**Connection config is runtime state.** The sidebar Settings dialog owns Host, Port, and Token;
`lib/connection.ts` validates and persists it in browser local storage, while `VITE_OW_*`
values remain first-run defaults. With no configured token, local development can still read
`/__token` from the **dev-only** Vite middleware (`vite.config.ts`). It has no production
equivalent. This developer workspace may use a git-ignored `.env.local` so local browser and
desktop debug builds connect without re-entry. Never commit that file: Vite embeds its values in
the built JavaScript, so any bundle produced with `VITE_OW_TOKEN` is private developer software,
not a distributable release. macOS permits user-configured HTTP/WS endpoints
for trusted LAN/tailnet debugging through the desktop `Info.plist` transport settings. Bundled
apps serve their static frontend from `http://localhost:14321` via `tauri-plugin-localhost` so
WKWebView does not block the plain-HTTP REST/WebSocket transport as mixed content. This plugin is
appropriate for the current trusted developer client; revisit the localhost threat model before
public distribution.

The token reaches any browser that can load the page. Serve on a trusted network only.

**WebSocket authentication and origin rejection are contract behavior.** `session.ts` reports
an authentication/origin close distinctly. If that behavior changes, update the shared
contract first and keep the client error path aligned with it.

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

**The first-run endpoint is the team's remote development server.** `VITE_OW_HOST` may override
it for another environment; a user-saved Settings value still wins on subsequent launches.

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
  stops meaning anything. Everything else is the warm-neutral ramp shared by the paper
  canvas and dense sidebar. Two token families in
  `index.css` stay unmerged on purpose — `--color-*` are our brand roles, the semantic set
  (`--background`, `--primary`, `--ring`, …) is what shadcn expects, mapped via
  `@theme inline`.
- New shadcn components land in `components/ui/` and are marked `linguist-vendored` in
  `.gitattributes`. We own them but rarely read them.

## Not built yet

Approvals, ask_user, attachments, model + mode pickers, interrupt, history replay, session
switching and per-reply usage all work. The Tauri 2 shell supports macOS development and local
bundles, but release signing/notarization is not configured. Missing product areas: skills,
memory, connectors, inbox, artifacts, and roots management.
