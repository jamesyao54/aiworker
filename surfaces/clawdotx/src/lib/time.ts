import { useEffect, useState } from "react";

/** One ticker for every timestamp on screen.
 *
 * A relative time that never updates is worse than no time at all — "刚刚" sitting on a
 * two-hour-old message is actively misleading. But one interval per message would mean
 * dozens of timers in a long transcript, so subscribers share a single 30s tick. */
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  timer ??= setInterval(() => listeners.forEach((l) => l()), 30_000);
  return () => {
    listeners.delete(fn);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => subscribe(() => setNow(Date.now())), []);
  return now;
}

const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

/** Relative while that is still the useful frame, absolute once "N days ago" stops being
 *  one — past a week the reader wants the date, not arithmetic.
 *
 *  English on purpose: timestamps, counts and status are system chrome, and keeping them
 *  in one language stops the metadata row from code-switching mid-line. */
export function formatRelative(at: number, now: number): string {
  const secs = Math.max(0, Math.round((now - at) / 1000));
  if (secs < 45) return "just now";
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;

  const d = new Date(at);
  const hhmm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const days = Math.round(hours / 24);
  if (days === 1) return `Yesterday ${hhmm}`;
  if (days < 7) return `${days}d ago`;

  const date = `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  return d.getFullYear() === new Date(now).getFullYear()
    ? `${date}, ${hhmm}`
    : `${date}, ${d.getFullYear()}`;
}

/** Absolute time for the tooltip — the relative string is for scanning, this is for
 *  when the reader actually needs to know. */
export function formatAbsolute(at: number): string {
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
