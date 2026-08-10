import type { StoredMessage } from "./api";
import type { Item } from "../store";

/** Rebuild the transcript from a persisted thread.
 *
 * This is the SECOND data path into the same UI: live turns arrive as engine events,
 * a reload arrives as provider-format messages. They must land on the same `Item[]`,
 * which is the single most bug-prone seam in a surface like this (the official GUI
 * splits it out as itemsFromMessages.ts for exactly that reason).
 *
 * Tool output lives in a SEPARATE `role:"tool"` message keyed by `tool_call_id`, so
 * results are indexed first and then joined onto the assistant's tool_calls. */
export function itemsFromMessages(messages: StoredMessage[]): Item[] {
  const results = new Map<string, string>();
  for (const m of messages) {
    if (m.role === "tool" && m.tool_call_id) {
      results.set(m.tool_call_id, textOf(m.content));
    }
  }

  const items: Item[] = [];
  for (const m of messages) {
    // The system prompt is context, not conversation.
    if (m.role === "system" || m.role === "tool") continue;

    if (m.role === "user") {
      items.push({ kind: "user", text: textOf(m.content) });
      continue;
    }

    const text = textOf(m.content);
    // `ts` is unix SECONDS on the wire; the UI works in ms.
    const at = m.ts ? m.ts * 1000 : undefined;
    if (text) items.push({ kind: "assistant", text, streaming: false, at });

    for (const call of m.tool_calls ?? []) {
      const preview = results.get(call.id);
      items.push({
        kind: "tool",
        name: call.function.name,
        // A call with no stored result never completed (interrupted, or the process
        // died mid-turn) — don't render it as a success.
        status: preview === undefined ? "interrupted" : "ok",
        preview: preview ? truncate(preview) : undefined,
      });
    }
  }
  return items;
}

/** Attachments make `content` an array of parts; plain turns keep it a string. */
function textOf(content: StoredMessage["content"]): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .filter((p) => p.type === "text" && p.text)
      .map((p) => p.text)
      .join("");
  }
  return "";
}

function truncate(s: string, max = 300): string {
  return s.length <= max ? s : s.slice(0, max - 3) + "...";
}
