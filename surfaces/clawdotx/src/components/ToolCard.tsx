import { useState } from "react";
import { CheckIcon, ChevronRightIcon, SlashIcon, XIcon } from "lucide-react";
import type { ToolStatus } from "../store";
import { cn } from "../lib/utils";

/** A tool call, collapsed to one line by default.
 *
 * The old card dumped the raw arguments+result JSON inline, which buried the answer
 * under machinery on every single call. A tool call is a step the agent took, not
 * content the reader asked for: show WHAT ran and whether it worked, and keep the
 * payload one click away. */
export function ToolCard({
  name,
  status,
  preview,
}: {
  name: string;
  status: ToolStatus;
  preview?: string;
}) {
  const [open, setOpen] = useState(false);
  const expandable = Boolean(preview);

  return (
    <div className="overflow-hidden rounded-lg border border-line/70 bg-panel/70">
      <button
        onClick={() => expandable && setOpen((v) => !v)}
        disabled={!expandable}
        className={cn(
          "flex min-h-8 w-full items-center gap-2 px-2.5 py-1 text-left",
          expandable && "transition-colors hover:bg-wash/80",
        )}
      >
        <StatusMark status={status} />
        <span className="font-mono text-[12px] text-ink">{name}</span>
        <span className="flex-1" />
        {expandable && (
          <ChevronRightIcon
            className={cn(
              "size-3.5 text-subtle transition-transform",
              open && "rotate-90",
            )}
          />
        )}
      </button>

      {open && preview && (
        <pre className="max-h-64 overflow-auto border-t border-line bg-paper/55 px-3 py-2.5 font-mono text-[11px] leading-5 whitespace-pre-wrap text-dim">
          {pretty(preview)}
        </pre>
      )}
    </div>
  );
}

function StatusMark({ status }: { status: ToolStatus }) {
  if (status === "running") {
    return (
      <span className="size-3.5 shrink-0 animate-spin rounded-full border-[1.5px] border-line border-t-dim" />
    );
  }
  const cls = "size-3.5 shrink-0";
  if (status === "ok") return <CheckIcon className={cn(cls, "text-emerald-600")} />;
  if (status === "interrupted") return <SlashIcon className={cn(cls, "text-subtle")} />;
  return <XIcon className={cn(cls, "text-brand-strong")} />;
}

/** The preview is a JSON blob escaped onto one line; re-indent it when it parses so the
 *  expanded view is readable, and fall back to the raw string when it doesn't (it is
 *  truncated at 300 chars server-side, so a long payload arrives incomplete). */
function pretty(preview: string): string {
  try {
    return JSON.stringify(JSON.parse(preview.replace(/\\n/g, "\n")), null, 2);
  } catch {
    return preview.replace(/\\n/g, "\n");
  }
}
