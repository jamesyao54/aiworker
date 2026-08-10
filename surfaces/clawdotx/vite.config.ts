import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Port 1421 (the official GUI owns 1420) with strictPort, and host 0.0.0.0 so the
// dev server is reachable over the LAN / Tailscale address rather than loopback only.
//
// The launch token is served by a dev-only endpoint that re-reads the file PER REQUEST
// instead of being baked in at config time. `openworker-server` mints a fresh token on
// every start (and deletes it on exit), so a baked-in copy goes stale the moment the
// backend restarts — which during development is constantly. Reading per request means
// the client just reloads.
//
// The token still reaches any browser that can load this page: serve it only on a
// network you trust (a tailnet is fine; the open internet is not).
function tokenPath(): string {
  const state =
    process.env.COWORKER_STATE_DIR ||
    (process.platform === "win32"
      ? path.join(process.env.APPDATA || os.homedir(), "coworker")
      : path.join(os.homedir(), ".config", "coworker"));
  return path.join(state, "sidecar-8765.token");
}

const serveToken = {
  name: "clawdotx-token",
  configureServer(server: { middlewares: { use: Function } }) {
    server.middlewares.use((req: any, res: any, next: () => void) => {
      if (req.url?.split("?")[0] !== "/__token") return next();
      let token = "";
      try {
        token = fs.readFileSync(tokenPath(), "utf8").trim();
      } catch {
        // Backend not up yet — an empty token surfaces as a 401 in the UI.
      }
      res.setHeader("Content-Type", "text/plain");
      res.setHeader("Cache-Control", "no-store");
      res.end(token);
    });
  },
};

export default defineConfig({
  // Relative base so the bundle also loads from the tauri:// origin later (absolute
  // /assets 404s there). Safe for deep links because routing lives in the hash.
  base: "./",
  plugins: [react(), tailwindcss(), tsconfigPaths(), serveToken],
  server: { host: "0.0.0.0", port: 1421, strictPort: true },
  clearScreen: false,
  envPrefix: ["VITE_"],
});
