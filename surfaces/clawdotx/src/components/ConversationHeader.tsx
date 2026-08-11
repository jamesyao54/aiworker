import { CircleIcon, TerminalSquareIcon } from "lucide-react";
import { useStore } from "@/store";

/** The native title bar is overlaid on macOS, so this row is both the window's drag
 *  surface and the conversation's stable context. Keeping the session title visible
 *  prevents a long transcript from feeling like an anonymous document. */
export function ConversationHeader() {
  const { sessions, sessionId, status } = useStore();
  const title = sessions.find((session) => session.session_id === sessionId)?.title || "新会话";
  const connected = status.state === "ready";

  return (
    <header
      data-tauri-drag-region
      className="flex h-11 shrink-0 items-center border-b border-line/60 bg-paper/96 px-5"
    >
      <div data-tauri-drag-region className="flex min-w-0 items-center gap-2.5">
        <TerminalSquareIcon className="size-4 shrink-0 text-subtle" />
        <h1 className="truncate text-[13px] font-semibold tracking-[-0.01em] text-ink">
          {title}
        </h1>
        <span className="hidden rounded-md bg-panel px-1.5 py-0.5 text-[10px] font-medium text-dim sm:inline">
          Clawdot X
        </span>
      </div>
      <div data-tauri-drag-region className="flex-1" />
      <div
        data-tauri-drag-region
        className="flex items-center gap-1.5 text-[10px] font-medium text-subtle"
      >
        <CircleIcon
          className={connected ? "size-2 fill-emerald-600 text-emerald-600" : "size-2 fill-subtle text-subtle"}
        />
        {connected ? "在线" : "离线"}
      </div>
    </header>
  );
}
