import { marked } from "marked";
import { memo, useMemo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import { CodeBlock } from "./CodeBlock";

// Element styling lives here rather than in a `prose` class so each tag can be tuned
// for a chat transcript (tighter vertical rhythm than an article).
const components: Components = {
  p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
  h1: ({ children }) => (
    <h1 className="mt-7 mb-2.5 text-[18px] font-semibold tracking-[-0.02em] first:mt-0">{children}</h1>
  ),
  h2: ({ children }) => (
    <h2 className="mt-6 mb-2 text-[16px] font-semibold tracking-[-0.015em] first:mt-0">{children}</h2>
  ),
  h3: ({ children }) => (
    <h3 className="mt-5 mb-1.5 text-[14px] font-semibold first:mt-0">{children}</h3>
  ),
  ul: ({ children }) => (
    <ul className="mb-3 list-disc space-y-1 pl-5 last:mb-0 marker:text-subtle">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="mb-3 list-decimal space-y-1 pl-5 last:mb-0 marker:text-subtle">{children}</ol>
  ),
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      className="text-brand underline underline-offset-2"
    >
      {children}
    </a>
  ),
  blockquote: ({ children }) => (
    <blockquote className="mb-3.5 border-l-2 border-line py-0.5 pl-3.5 text-dim last:mb-0">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-6 border-line" />,
  // Wide tables must scroll inside their own box or they blow out the transcript width.
  table: ({ children }) => (
    <div className="mb-3.5 overflow-x-auto last:mb-0">
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border-b border-line px-3 py-1.5 text-left font-medium">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border-b border-line/50 px-3 py-1.5 align-top">{children}</td>
  ),
  code: ({ className, children }) => {
    const lang = /language-(\w+)/.exec(className || "")?.[1];
    const text = String(children).replace(/\n$/, "");
    // react-markdown routes both fences and inline spans here; only a fence carries a
    // language class or a newline.
    if (!lang && !text.includes("\n")) {
      return (
        <code className="rounded-md bg-wash px-1.5 py-0.5 font-mono text-[0.85em] text-ink">
          {children}
        </code>
      );
    }
    return <CodeBlock code={text} lang={lang} />;
  },
  pre: ({ children }) => <>{children}</>, // CodeBlock supplies its own <pre>
};

const plugins = [remarkGfm, remarkBreaks];

/** One markdown block, memoized on its own text.
 *
 * Streaming appends to the END of the message, so without this every token re-parses
 * and re-renders the whole response. Splitting into blocks means only the last one is
 * dirty on each delta — the technique prompt-kit uses, and the reason a long streamed
 * answer stays smooth. */
const Block = memo(
  ({ text }: { text: string }) => (
    <ReactMarkdown remarkPlugins={plugins} components={components}>
      {text}
    </ReactMarkdown>
  ),
  (a, b) => a.text === b.text,
);
Block.displayName = "MarkdownBlock";

export const Markdown = memo(({ children }: { children: string }) => {
  const blocks = useMemo(
    () => marked.lexer(children).map((t) => t.raw),
    [children],
  );
  return (
    <div className="text-[14px] leading-[1.5] font-[450] tracking-[-0.002em]">
      {blocks.map((b, i) => (
        <Block key={i} text={b} />
      ))}
    </div>
  );
});
Markdown.displayName = "Markdown";
