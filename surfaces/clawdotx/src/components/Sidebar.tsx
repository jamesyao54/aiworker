import { PlusIcon } from "lucide-react";
import {
  Sidebar as UISidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { useStore } from "../store";
import { cn } from "../lib/utils";
import { Logo } from "./Logo";

/** `collapsible="none"` keeps this a plain fixed rail: the collapsible/offcanvas modes
 *  need SidebarProvider's cookie + keyboard-shortcut machinery, which buys nothing for a
 *  desktop-width single-pane app. */
export function Sidebar() {
  const { sessions, sessionId, newSession, openSession, status } = useStore();

  return (
    <UISidebar collapsible="none" className="w-64 shrink-0 border-r border-line">
      <SidebarHeader className="gap-3 px-3 pt-4">
        <div className="flex items-center gap-2 px-2">
          <Logo className="size-5" />
          <span className="text-[15px] font-semibold tracking-tight">Clawdot·X</span>
        </div>
        <SidebarMenuButton
          onClick={() => newSession()}
          className="bg-brand/15 text-brand hover:bg-brand/25 hover:text-brand active:bg-brand/25 active:text-brand"
        >
          <PlusIcon className="size-4" />
          新会话
        </SidebarMenuButton>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          {sessions.length === 0 ? (
            <p className="px-2 py-1 text-xs text-subtle">还没有会话</p>
          ) : (
            <>
              <SidebarGroupLabel>Recent</SidebarGroupLabel>
              <SidebarMenu>
                {sessions.map((s) => (
                  <SidebarMenuItem key={s.session_id}>
                    <SidebarMenuButton
                      isActive={s.session_id === sessionId}
                      onClick={() => void openSession(s.session_id)}
                      className="text-dim data-[active=true]:text-ink"
                    >
                      <span className="truncate">{s.title}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </>
          )}
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="flex-row items-center gap-2 border-t border-line px-4 py-3 text-xs text-subtle">
        <span
          className={cn(
            "size-1.5 shrink-0 rounded-full",
            status.state === "ready"
              ? "bg-emerald-600"
              : status.state === "connecting"
                ? "bg-amber-600"
                : "bg-brand-strong",
          )}
        />
        {status.state === "ready"
          ? "Connected"
          : status.state === "connecting"
            ? "Connecting…"
            : "Disconnected"}
      </SidebarFooter>
    </UISidebar>
  );
}
