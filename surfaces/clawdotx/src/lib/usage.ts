import type { AssistantMessageData } from "./protocol";

/** Cumulative token accounting for a session.
 *
 * Two different numbers, easy to conflate:
 *  - **context** — what occupied the window on the LAST round-trip. Prompt-side only,
 *    and it does NOT accumulate: each turn re-sends the thread, so the latest reading
 *    replaces the previous one. This is what the fill bar shows.
 *  - **billed** — input+output summed across every round-trip. This only grows.
 *
 * `cache_read`/`cache_write` are prompt tokens too, so they count toward context even
 * though they are billed differently. Providers that report no cache split leave them
 * at 0 (engine never guesses). */
export interface Usage {
  context: number;
  inputTotal: number;
  outputTotal: number;
  cacheReadTotal: number;
}

export const emptyUsage = (): Usage => ({
  context: 0,
  inputTotal: 0,
  outputTotal: 0,
  cacheReadTotal: 0,
});

export function addTurn(u: Usage, data: AssistantMessageData): Usage {
  const t = data.usage;
  if (!t) return u; // provider reported nothing — never fabricate a number
  const input = t.input ?? 0;
  const cacheRead = t.cache_read ?? 0;
  const cacheWrite = t.cache_write ?? 0;
  return {
    context: input + cacheRead + cacheWrite,
    inputTotal: u.inputTotal + input,
    outputTotal: u.outputTotal + (t.output ?? 0),
    cacheReadTotal: u.cacheReadTotal + cacheRead,
  };
}

export function fmtTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}k`;
  return String(n);
}
