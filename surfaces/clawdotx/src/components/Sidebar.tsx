import { Fragment, useMemo, useState } from "react";
import {
  ChevronDownIcon,
  ListTodoIcon,
  MessageCircleIcon,
  PlusIcon,
  SettingsIcon,
  UserRoundIcon,
} from "lucide-react";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useStore } from "../store";
import type { SessionRow } from "../lib/api";
import { cn } from "../lib/utils";
import { Logo } from "./Logo";
import { SettingsDialog } from "./SettingsDialog";

/** `collapsible="none"` keeps this a plain fixed rail: the collapsible/offcanvas modes
 *  need SidebarProvider's cookie + keyboard-shortcut machinery, which buys nothing for a
 *  desktop-width single-pane app. */
export function Sidebar() {
  const { sessions, sessionId, newSession, openSession, status, connectionError } = useStore();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const desktop = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

  const connection = connectionPresentation(status.state);
  const sessionGroups = useMemo(() => groupSessions(sessions), [sessions]);

  return (
    <>
      <UISidebar collapsible="none" className="w-[15rem] shrink-0 bg-panel">
        <SidebarHeader
          className={cn("gap-0.5 px-2 pb-0.5", desktop ? "pt-[3rem]" : "pt-2")}
        >
          <div data-tauri-drag-region className="flex h-7 items-center gap-1.5 px-1.5">
            <Logo className="size-4" />
            <span className="text-[13px] font-[650] tracking-[-0.015em]">Clawdot·X</span>
            <span data-tauri-drag-region className="flex-1" />
          </div>
          <SidebarMenuButton
            onClick={() => newSession()}
            className="clawdot-session-button h-7 rounded-[5px] px-1.5 text-[13px] font-semibold text-ink hover:bg-wash/75 hover:text-ink active:bg-wash"
          >
            <PlusIcon className="size-3.5 text-dim" />
            新会话
          </SidebarMenuButton>
        </SidebarHeader>

        <SidebarContent className="gap-0">
          <SidebarGroup className="px-1.5 pt-1.5">
            {sessions.length === 0 ? (
              <p className="px-2 py-1.5 text-[12px] font-medium text-subtle">还没有会话</p>
            ) : (
              sessionGroups.map((group) => (
                <Fragment key={group.label}>
                  <SidebarGroupLabel className="mt-1.5 h-5 px-2 text-[12px] font-medium tracking-[-0.005em] text-subtle first:mt-0">
                    <span>{group.label}</span>
                  </SidebarGroupLabel>
                  <SidebarMenu className="gap-0.5">
                    {group.sessions.map((s) => (
                      <SidebarMenuItem key={s.session_id}>
                        <SidebarMenuButton
                          isActive={s.session_id === sessionId}
                          onClick={() => void openSession(s.session_id)}
                          className="clawdot-session-button h-7 rounded-[5px] px-2 text-[12px] font-medium text-dim hover:bg-wash/60 hover:text-ink data-[active=true]:bg-wash data-[active=true]:font-semibold data-[active=true]:text-ink"
                        >
                          <SessionIcon agent={s.agent} />
                          <span className="truncate">{s.title}</span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    ))}
                  </SidebarMenu>
                </Fragment>
              ))
            )}
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter className="bg-panel p-1.5">
          <div className="flex items-center gap-0.5">
            <DropdownMenu>
              <DropdownMenuTrigger className="flex h-9 min-w-0 flex-1 items-center gap-1.5 rounded-[5px] px-1.5 text-left outline-none transition-colors hover:bg-wash/65 focus-visible:ring-1 focus-visible:ring-dim/30">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-wash text-[10px] font-semibold text-dim">
                  J
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-semibold leading-4 text-ink">James</span>
                  <span className="block truncate text-[10px] font-medium leading-3 text-subtle">本地用户</span>
                </span>
                <ChevronDownIcon className="size-3 shrink-0 text-subtle" />
              </DropdownMenuTrigger>

              <DropdownMenuContent side="top" align="start" sideOffset={8} className="w-60 rounded-xl p-1.5">
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="px-2 py-1.5 text-[11px] font-normal text-subtle">
                    本地调试账户
                  </DropdownMenuLabel>
                  <DropdownMenuItem
                    onClick={() => setSettingsOpen(true)}
                    className="h-9 cursor-pointer gap-2 rounded-lg px-2 text-sm"
                  >
                    <SettingsIcon className="size-4 text-dim" />
                    设置
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem disabled className="h-9 gap-2 rounded-lg px-2 text-sm">
                  <UserRoundIcon className="size-4 text-dim" />
                  账户功能即将推出
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <button
              onClick={() => setSettingsOpen(true)}
              title={connectionError || connection.label}
              aria-label={`${connection.label}，打开连接设置`}
              className="flex h-9 shrink-0 items-center gap-1.5 rounded-[5px] px-1.5 text-[10px] font-semibold text-dim outline-none transition-colors hover:bg-wash/65 hover:text-ink focus-visible:ring-1 focus-visible:ring-dim/30"
            >
              <span className={cn("size-1.5 rounded-full", connection.dot)} />
              <span>{connection.label}</span>
            </button>
          </div>
        </SidebarFooter>
      </UISidebar>

      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
    </>
  );
}

/** The server persists the persona binding in SessionRow.agent. Chat is the only
 *  conversational surface; every other persona represents a piece of work. */
function SessionIcon({ agent }: { agent: string }) {
  const className = "size-3 shrink-0 stroke-[1.8] text-subtle";
  return agent === "chat" ? (
    <MessageCircleIcon className={className} aria-hidden="true" />
  ) : (
    <ListTodoIcon className={className} aria-hidden="true" />
  );
}

function connectionPresentation(state: string): { label: string; dot: string } {
  if (state === "ready") return { label: "已连接", dot: "bg-emerald-600" };
  if (state === "connecting") return { label: "连接中", dot: "bg-amber-600" };
  return { label: "未连接", dot: "bg-brand-strong" };
}

function groupSessions(sessions: SessionRow[]): Array<{ label: string; sessions: SessionRow[] }> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const weekAgo = new Date(today);
  weekAgo.setDate(weekAgo.getDate() - 7);

  const groups = [
    { label: "今天", sessions: [] as SessionRow[] },
    { label: "过去 7 天", sessions: [] as SessionRow[] },
    { label: "更早", sessions: [] as SessionRow[] },
  ];

  for (const session of sessions) {
    const updated = new Date(session.updated_at);
    if (updated >= today) groups[0].sessions.push(session);
    else if (updated >= weekAgo) groups[1].sessions.push(session);
    else groups[2].sessions.push(session);
  }

  return groups.filter((group) => group.sessions.length > 0);
}
