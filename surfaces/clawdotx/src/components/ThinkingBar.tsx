import { useEffect, useState } from "react";
import { ChevronRightIcon } from "lucide-react";
import { useStore } from "./../store";
import { pickThinkingWord } from "../lib/thinking";
import { cn } from "../lib/utils";
import { Loader } from "./Loader";

const WORD_MS = 3000;

/** The gap between "sent" and "first token" used to be blank — with a reasoning model
 *  that gap can run for many seconds, and silence reads as a hang.
 *
 *  Three jobs in one strip: prove work is happening (loader), say how long it has been
 *  going (elapsed), and expose the thinking text when the model produces any. Reasoning
 *  is collapsed by default — it is a debugging aid, not the answer, and display-only
 *  (the engine never replays it to a provider). */
export function ThinkingBar() {
  const running = useStore((s) => s.running);
  const reasoning = useStore((s) => s.reasoning);
  const items = useStore((s) => s.items);
  const initialWord = useStore((s) => s.thinkingWord);
  const startedAt = useStore((s) => s.turnStartedAt);

  const [open, setOpen] = useState(false);
  const [word, setWord] = useState(initialWord);
  const [elapsed, setElapsed] = useState(0);

  // The store seeds the first word at turn start; from there the strip rotates itself.
  // Both timers exist only while a turn is in flight — an interval left running behind
  // a hidden component would keep re-rendering the transcript forever.
  useEffect(() => {
    if (!running) return;
    setWord(initialWord);
    const words = setInterval(() => setWord(pickThinkingWord()), WORD_MS);
    const clock = setInterval(
      () => setElapsed(startedAt ? Date.now() - startedAt : 0),
      1000,
    );
    return () => {
      clearInterval(words);
      clearInterval(clock);
    };
  }, [running, initialWord, startedAt]);

  // Once text starts arriving the transcript speaks for itself.
  const last = items.at(-1);
  const streaming = last?.kind === "assistant" && last.streaming;
  if (!running || streaming) return null;

  const hasReasoning = reasoning.trim().length > 0;
  const secs = Math.floor(elapsed / 1000);

  return (
    <div className="text-[13px]">
      <button
        onClick={() => hasReasoning && setOpen((v) => !v)}
        disabled={!hasReasoning}
        className={cn(
          "flex items-center gap-2 text-subtle",
          hasReasoning && "transition-colors hover:text-ink",
        )}
      >
        <Loader className="text-brand" />
        {secs > 0 && <span className="tabular-nums">{fmtElapsed(secs)}</span>}
        {secs > 0 && <span className="text-subtle">·</span>}
        {/* Shimmer rather than a pulse: the highlight sweeps across the glyphs so the
            word stays readable the whole time. */}
        <span className="text-shimmer">{word}…</span>
        {hasReasoning && (
          <ChevronRightIcon
            className={cn("size-3.5 transition-transform", open && "rotate-90")}
          />
        )}
      </button>

      {open && hasReasoning && (
        <div className="mt-2 border-l-2 border-line pl-3 text-[13px] leading-6 whitespace-pre-wrap text-dim">
          {reasoning}
        </div>
      )}
    </div>
  );
}

function fmtElapsed(secs: number): string {
  if (secs < 60) return `${secs}s`;
  return `${Math.floor(secs / 60)}m ${secs % 60}s`;
}
