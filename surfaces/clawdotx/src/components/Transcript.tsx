import { useEffect, useRef, useState } from "react";
import { useStore, type Item } from "../store";
import { Column } from "./Column";
import { ThinkingBar } from "./ThinkingBar";
import { ToolCard } from "./ToolCard";
import { Logo } from "./Logo";
import { ArrowDownIcon } from "lucide-react";
import { AssistantMessage } from "./AssistantMessage";

export function Transcript() {
  const items = useStore((s) => s.items);
  const end = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState(true);

  // Follow the stream only while the reader is already at the bottom. Scrolling up
  // during a long reply used to be futile — every token yanked the view back down.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onScroll = () => {
      setPinned(el.scrollHeight - el.scrollTop - el.clientHeight < 80);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (pinned) end.current?.scrollIntoView({ behavior: "smooth" });
  }, [items, pinned]);

  if (items.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden px-6">
        <div className="max-w-md text-center">
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl border border-line bg-panel shadow-sm">
            <Logo className="size-7" />
          </div>
          <h1 className="mb-2 text-[22px] font-semibold tracking-[-0.03em]">
            今天做点什么？
          </h1>
          <p className="text-[13px] leading-6 text-dim">
            直接说需求就行。要动文件或跑命令时，会先弹审批卡片等你确认。
          </p>
        </div>
      </div>
    );
  }

  return (
    <div ref={scroller} className="relative min-h-0 flex-1 overscroll-contain overflow-y-auto">
      <Column className="flex flex-col pt-6 pb-10">
        {items.map((item, i) => (
          <div
            key={i}
            className={
              item.kind === "user"
                ? "mt-8 first:mt-0" // a new turn opens here
                : items[i - 1]?.kind === "user"
                  ? "mt-4" // the reply to it
                  : item.kind === "tool" && items[i - 1]?.kind === "tool"
                    ? "mt-1.5" // tool sequences should read as one run
                    : "mt-3" // continuation within the same reply
            }
          >
            <Row item={item} />
          </div>
        ))}
        <div className="mt-4">
          <ThinkingBar />
        </div>
        <div ref={end} />
      </Column>

      {!pinned && (
        <button
          onClick={() => {
            setPinned(true);
            end.current?.scrollIntoView({ behavior: "smooth" });
          }}
          aria-label="回到底部"
          className="sticky bottom-4 left-1/2 flex size-8 -translate-x-1/2 items-center justify-center rounded-full border border-line bg-paper text-dim shadow-md transition-colors hover:text-ink"
        >
          <ArrowDownIcon className="size-4" />
        </button>
      )}
    </div>
  );
}

function Row({ item }: { item: Item }) {
  if (item.kind === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[78%] whitespace-pre-wrap rounded-[14px] bg-wash/65 px-3.5 py-2 text-[14px] leading-[1.5] font-[450] text-ink">
          {item.text}
        </div>
      </div>
    );
  }

  if (item.kind === "assistant") {
    return (
      <div>
        <AssistantMessage
          text={item.text}
          streaming={item.streaming}
          at={item.at}
          meta={item.meta}
        />
      </div>
    );
  }

  if (item.kind === "tool") {
    return <ToolCard name={item.name} status={item.status} preview={item.preview} />;
  }

  return (
    <div
      className={`rounded-xl px-3.5 py-2.5 text-xs ${
        item.tone === "error"
          ? "bg-brand-soft text-brand-strong"
          : "bg-panel text-dim"
      }`}
    >
      {item.text}
    </div>
  );
}
