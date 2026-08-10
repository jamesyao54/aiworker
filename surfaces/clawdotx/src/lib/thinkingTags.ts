/** Split an assistant reply into thinking blocks and answer prose.
 *
 * Some models put their reasoning in the message CONTENT wrapped in pseudo-XML rather
 * than in the provider's own reasoning channel (`reasoning_delta`). Rendered as-is the
 * tags show up as literal `<thinking>` text in the middle of the answer.
 *
 * Streaming matters here: an opening tag arrives long before its close, so an unclosed
 * block is treated as thinking-to-end rather than as prose. Otherwise the reasoning
 * would render as the answer for several seconds and then abruptly re-render. */
export type Segment =
  | { kind: "answer"; text: string }
  | { kind: "thinking"; text: string; open: boolean };

const OPEN = /<(thinking|think|thought)>/i;
const close = (tag: string) => new RegExp(`</${tag}>`, "i");

export function splitThinking(text: string): Segment[] {
  const out: Segment[] = [];
  let rest = text;

  for (;;) {
    const start = OPEN.exec(rest);
    if (!start) break;

    const before = rest.slice(0, start.index);
    if (before.trim()) out.push({ kind: "answer", text: before });

    const after = rest.slice(start.index + start[0].length);
    const end = close(start[1]).exec(after);
    if (!end) {
      // Still streaming inside the block.
      out.push({ kind: "thinking", text: after, open: true });
      return out;
    }
    out.push({ kind: "thinking", text: after.slice(0, end.index), open: false });
    rest = after.slice(end.index + end[0].length);
  }

  if (rest.trim()) out.push({ kind: "answer", text: rest });
  return out;
}

/** True when the reply carries no thinking tags at all — lets the common case skip the
 *  segmented render path entirely. */
export function hasThinkingTags(text: string): boolean {
  return OPEN.test(text);
}
