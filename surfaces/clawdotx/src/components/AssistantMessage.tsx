import { useMemo, useState } from "react";
import { BrainIcon, CheckIcon, ChevronRightIcon, CopyIcon } from "lucide-react";
import { hasThinkingTags, splitThinking } from "../lib/thinkingTags";
import { formatAbsolute, formatRelative, useNow } from "../lib/time";
import { fmtTokens } from "../lib/usage";
import { cn } from "../lib/utils";
import { Markdown } from "./Markdown";

export function AssistantMessage({
  text,
  streaming,
  at,
  meta,
}: {
  text: string;
  streaming: boolean;
  at?: number;
  meta?: { ms: number; input: number; output: number };
}) {
  const now = useNow();
  // The overwhelmingly common case is a reply with no inline thinking; skip the
  // segmenting work (and its re-renders on every streamed token) entirely.
  const segments = useMemo(
    () => (hasThinkingTags(text) ? splitThinking(text) : null),
    [text],
  );

  return (
    <div className="group/msg">
      {segments ? (
        segments.map((seg, i) =>
          seg.kind === "thinking" ? (
            <ThinkingBlock key={i} text={seg.text} open={seg.open} />
          ) : (
            <Markdown key={i}>{seg.text}</Markdown>
          ),
        )
      ) : (
        <Markdown>{text}</Markdown>
      )}

      {streaming && <span className="animate-pulse text-brand">▍</span>}

      {/* Metadata row: what you can do with the reply, when it landed, what it cost.
          Revealed on hover — none of it is the answer, and a permanent strip under every
          message turns a conversation into a log. focus-within keeps it keyboard-reachable. */}
      {!streaming && text.trim() && (
        <div className="mt-2.5 flex items-center gap-2 text-[10px] text-subtle opacity-65 transition-opacity group-hover/msg:opacity-100 focus-within:opacity-100">
          <CopyButton text={stripThinking(text)} />
          {at && (
            <time
              dateTime={new Date(at).toISOString()}
              title={formatAbsolute(at)}
              className="tabular-nums"
            >
              {formatRelative(at, now)}
            </time>
          )}
          {meta && (
            <span className="font-mono">
              {fmtMs(meta.ms)} · {fmtTokens(meta.input)} in · {fmtTokens(meta.output)} out
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function fmtMs(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  const s = ms / 1000;
  return s < 60 ? `${s.toFixed(1)}s` : `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`;
}

/** Reasoning the model wrote into the reply body. Collapsed: it is working-out, not the
 *  answer, and it is often longer than the answer itself. */
function ThinkingBlock({ text, open: streaming }: { text: string; open: boolean }) {
  const [open, setOpen] = useState(false);
  const show = open || streaming;

  return (
    <div className="my-3 rounded-xl border border-line bg-panel">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-1.5 px-3 py-2 text-left text-xs text-dim transition-colors hover:text-ink"
      >
        <BrainIcon className="size-3.5" />
        <span>思考过程</span>
        {streaming && <span className="text-shimmer">进行中</span>}
        <span className="flex-1" />
        <ChevronRightIcon
          className={cn("size-3.5 transition-transform", show && "rotate-90")}
        />
      </button>
      {show && (
        <div className="max-h-72 overflow-y-auto border-t border-line px-3 py-2 text-[13px] leading-[1.6] whitespace-pre-wrap text-dim">
          {text.trim()}
        </div>
      )}
    </div>
  );
}

/** Copy the answer, not the working-out. */
function stripThinking(text: string): string {
  return splitThinking(text)
    .filter((s) => s.kind === "answer")
    .map((s) => s.text)
    .join("")
    .trim();
}

export function CopyButton({ text, className }: { text: string; className?: string }) {
  const [done, setDone] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard API needs a secure context; over plain http on a LAN address it is
      // unavailable, so fall back to the legacy path rather than failing silently.
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setDone(true);
    setTimeout(() => setDone(false), 1400);
  };

  return (
    <button
      onClick={copy}
      title="复制"
      aria-label="复制"
      className={cn(
        "flex size-5 shrink-0 items-center justify-center rounded transition-colors",
        "text-subtle hover:bg-wash hover:text-ink",
        className,
      )}
    >
      {done ? (
        <CheckIcon className="size-3 text-emerald-600" />
      ) : (
        <CopyIcon className="size-3" />
      )}
    </button>
  );
}
