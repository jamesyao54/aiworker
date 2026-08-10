import { useEffect, useState } from "react";
import { CopyButton } from "./AssistantMessage";

/** Syntax highlighting via shiki, applied progressively.
 *
 * shiki loads grammars asynchronously, so the plain text renders immediately and is
 * swapped for highlighted markup once ready. During a streaming response the code in a
 * fence changes on every token — highlighting each intermediate state would burn CPU
 * for output nobody reads, so the swap simply lands whenever it lands. */
export function CodeBlock({ code, lang }: { code: string; lang?: string }) {
  const [html, setHtml] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setHtml(null);
    void (async () => {
      try {
        const { codeToHtml } = await import("shiki");
        const out = await codeToHtml(code, {
          lang: lang && lang.length < 20 ? lang : "text",
          theme: "github-light",
        });
        if (alive) setHtml(out);
      } catch {
        // Unknown language or shiki failed — the plain fallback below stays.
      }
    })();
    return () => {
      alive = false;
    };
  }, [code, lang]);

  return (
    <div className="group/msg my-3 overflow-hidden rounded-xl border border-line">
      <div className="flex items-center border-b border-line bg-panel px-3 py-1">
        <span className="font-mono text-[10px] tracking-wider text-subtle uppercase">
          {lang ?? "text"}
        </span>
        <span className="flex-1" />
        <CopyButton text={code} className="mt-0 size-6" />
      </div>
      {html ? (
        <div
          className="overflow-x-auto [&_pre]:!bg-transparent [&_pre]:p-3.5 [&_pre]:text-[12.5px] [&_pre]:leading-6"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ) : (
        <pre className="overflow-x-auto bg-panel p-3.5 font-mono text-[12.5px] leading-6 text-ink">
          <code>{code}</code>
        </pre>
      )}
    </div>
  );
}
