import { useEffect, useRef } from "react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { useStore } from "./store";
import { useRouteSession } from "./lib/router";
import { Sidebar } from "./components/Sidebar";
import { Transcript } from "./components/Transcript";
import { Composer } from "./components/Composer";
import { ApprovalCard } from "./components/ApprovalCard";
import { QuestionCard } from "./components/QuestionCard";

export default function App() {
  const { status, boot, syncRoute } = useStore();
  const routed = useRouteSession();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // StrictMode double-invokes effects in dev
    started.current = true;
    void boot();
  }, [boot]);

  // Back/Forward only changes the URL; this pulls the session in behind it. The store
  // ignores calls until boot() has finished, so the initial route is claimed once.
  useEffect(() => {
    void syncRoute(routed);
  }, [routed, syncRoute]);

  // Only a genuine failure gets a banner. `idle` is the pre-connect first paint, and
  // negating the good states made it flash for a frame on every load. Listing the bad
  // ones also means a future state defaults to silent rather than to a false alarm.
  const broken =
    status.state === "closed" ||
    status.state === "rejected" ||
    status.state === "error";

  return (
    // Every shadcn Sidebar part calls useSidebar(), which THROWS without this provider —
    // one missing wrapper takes down the whole tree, not just the rail.
    <SidebarProvider className="min-h-0">
      <div className="flex h-screen w-full bg-paper text-ink">
        <Sidebar />

        <main className="relative flex min-w-0 flex-1 flex-col">
          {broken && (
            /* `broken` narrows `status` to the three failure variants, each of
               which carries a detail — no fallback branch needed. */
            <div className="border-b border-line bg-brand-soft px-6 py-2 text-xs text-brand-strong">
              {status.detail}
            </div>
          )}

          <Transcript />
          <ApprovalCard />
          <QuestionCard />
          <Composer />
        </main>
      </div>
    </SidebarProvider>
  );
}
