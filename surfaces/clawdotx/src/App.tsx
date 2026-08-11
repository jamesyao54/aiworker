import { useEffect, useRef } from "react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { useStore } from "./store";
import { useRouteSession } from "./lib/router";
import { Sidebar } from "./components/Sidebar";
import { Transcript } from "./components/Transcript";
import { Composer } from "./components/Composer";
import { ApprovalCard } from "./components/ApprovalCard";
import { QuestionCard } from "./components/QuestionCard";
import { ConversationHeader } from "./components/ConversationHeader";

export default function App() {
  const { boot, syncRoute } = useStore();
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

  return (
    // Every shadcn Sidebar part calls useSidebar(), which THROWS without this provider —
    // one missing wrapper takes down the whole tree, not just the rail.
    <SidebarProvider
      className="h-full min-h-0 overflow-hidden"
      style={{ "--sidebar-width": "15rem" } as React.CSSProperties}
    >
      <div className="flex h-full w-full overflow-hidden bg-paper text-ink">
        <Sidebar />

        <main className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <ConversationHeader />
          <Transcript />
          <ApprovalCard />
          <QuestionCard />
          <Composer />
        </main>
      </div>
    </SidebarProvider>
  );
}
