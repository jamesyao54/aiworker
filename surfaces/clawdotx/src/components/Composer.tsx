import { useRef, useState } from "react";
import { ArrowUpIcon, PaperclipIcon, SquareIcon, XIcon } from "lucide-react";
import { useStore } from "../store";
import {
  MAX_ATTACHMENTS,
  MAX_ATTACHMENT_BYTES,
  MODES,
  type Attachment,
  type Mode,
} from "../lib/protocol";
import { cn } from "../lib/utils";
import { Column } from "./Column";
import { ContextMeter } from "./ContextMeter";
import { PickerMenu } from "./PickerMenu";

export function Composer() {
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [error, setError] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  const {
    send,
    running,
    interrupt,
    status,
    model,
    models,
    labels,
    setModel,
    mode,
    setMode,
    approval,
    question,
  } = useStore();

  // A pending approval or question SUSPENDS the engine: anything typed here would be
  // rejected by the server ("already running a turn") and the user would be stuck
  // staring at an input that silently does nothing. Lock it and say where to look.
  const awaiting = approval ? "approval" : question ? "question" : null;
  const disabled = status.state !== "ready" || awaiting !== null;
  const empty = !text.trim() && files.length === 0;

  const submit = () => {
    if (empty || running) return;
    send(text, files);
    setText("");
    setFiles([]);
    setError("");
    if (box.current) box.current.style.height = "auto";
  };

  const addFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    setError("");
    const next = [...files];
    for (const f of Array.from(list)) {
      if (next.length >= MAX_ATTACHMENTS) {
        setError(`最多 ${MAX_ATTACHMENTS} 个附件`);
        break;
      }
      const a = await toAttachment(f);
      if (!a) {
        setError(`不支持的文件类型：${f.name}`);
        continue;
      }
      next.push(a);
    }
    if (sizeOf(next) > MAX_ATTACHMENT_BYTES) {
      setError("附件总大小超过 15 MB");
      return;
    }
    setFiles(next);
  };

  const placeholder =
    awaiting === "approval"
      ? "请先在上方批准或拒绝这次操作"
      : awaiting === "question"
        ? "请先回答上方的问题"
        : status.state !== "ready"
          ? "未连接…"
          : "说点什么…";

  return (
    <div className="shrink-0 bg-paper/96 pt-2 pb-3.5">
      <Column>
        {/* One composed surface makes writing, permissions and runtime controls read as
            a single action area, matching mature desktop agent clients. */}
        <div
          className={cn(
            "rounded-2xl border bg-[#fffefa] px-3 py-2.5 shadow-[0_8px_20px_rgba(43,39,33,0.055),0_1px_2px_rgba(43,39,33,0.045)] transition-[border-color,box-shadow]",
            disabled
              ? "border-line"
              : "border-line focus-within:border-dim/35 focus-within:shadow-[0_10px_24px_rgba(43,39,33,0.07),0_1px_2px_rgba(43,39,33,0.05)]",
          )}
          onDrop={(e) => {
            e.preventDefault();
            void addFiles(e.dataTransfer.files);
          }}
          onDragOver={(e) => e.preventDefault()}
        >
          {files.length > 0 && (
            <div className="mb-1 flex flex-wrap gap-1.5 px-1">
              {files.map((f, i) => (
                <span
                  key={i}
                  className="flex items-center gap-1.5 rounded-lg border border-line bg-panel px-2 py-1 text-xs text-dim"
                >
                  {f.name || f.kind}
                  <button
                    onClick={() => setFiles(files.filter((_, j) => j !== i))}
                    className="text-subtle hover:text-ink"
                  >
                    <XIcon className="size-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="flex items-end gap-2 px-1 pt-1">
            <textarea
              ref={box}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                e.target.style.height = "auto";
                e.target.style.height = `${Math.min(e.target.scrollHeight, 220)}px`;
              }}
              onPaste={(e) => {
                if (e.clipboardData.files.length) {
                  e.preventDefault();
                  void addFiles(e.clipboardData.files);
                }
              }}
              onKeyDown={(e) => {
                // IME guard first: during CJK composition Enter commits the candidate
                // and must never submit.
                if ((e.nativeEvent as KeyboardEvent).isComposing) return;
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  submit();
                }
              }}
              rows={1}
              disabled={disabled}
              placeholder={placeholder}
              className="max-h-[220px] min-h-8 flex-1 resize-none bg-transparent px-1 py-1 text-[15px] leading-6 outline-hidden placeholder:text-subtle disabled:opacity-60"
            />
          </div>

          <div className="mt-1.5 flex items-center gap-1 border-t border-line/70 pt-2">
            <PickerMenu
              label="权限模式"
              value={mode}
              onSelect={(id) => setMode(id as Mode)}
              options={MODES.map((m) => ({
                id: m.id,
                label: m.label,
                hint: m.hint,
                caution: m.id === "auto",
              }))}
              className={cn(
                mode === "auto"
                  ? "bg-brand-soft text-brand-strong"
                  : mode === "interactive"
                    ? "text-dim"
                    : "text-brand",
              )}
              trigger={MODES.find((m) => m.id === mode)?.label ?? mode}
            />

          <button
            onClick={() => picker.current?.click()}
            disabled={disabled}
            title="添加附件"
            aria-label="添加附件"
            className="flex size-6 items-center justify-center rounded-md text-dim transition-colors hover:bg-wash hover:text-ink disabled:opacity-40"
          >
            <PaperclipIcon className="size-3.5" />
          </button>
          <input
            ref={picker}
            type="file"
            multiple
            hidden
            accept="image/*,application/pdf,text/*,.md,.json,.csv,.log"
            onChange={(e) => {
              void addFiles(e.target.files);
              e.target.value = "";
            }}
          />

          {error && <span className="text-[11px] text-brand-strong">{error}</span>}

            <div className="flex-1" />

            <ContextMeter />

            <PickerMenu
              label="模型"
              align="end"
              value={model}
              onSelect={setModel}
              options={models.map((m) => ({ id: m, label: labels[m] ?? m }))}
              className="max-w-52 text-dim"
              trigger={<span className="max-w-40 truncate">{labels[model] ?? model}</span>}
            />

            <button
              onClick={running ? interrupt : submit}
              disabled={disabled || (empty && !running)}
              title={running ? "停止" : "发送 (⌘ + Enter)"}
              aria-label={running ? "停止" : "发送"}
              className={cn(
                "ml-1 flex size-8 shrink-0 items-center justify-center rounded-full transition-[background-color,color,transform] active:scale-95",
                running
                  ? "border border-brand-strong text-brand-strong hover:bg-brand-soft"
                  : "bg-brand text-paper hover:bg-brand-strong disabled:bg-wash disabled:text-subtle",
              )}
            >
              {running ? <SquareIcon className="size-3" /> : <ArrowUpIcon className="size-4" />}
            </button>
          </div>
        </div>
      </Column>
    </div>
  );
}

/** Files become protocol attachments. Images and PDFs ride as base64 data URLs; text
 *  files are inlined so the model sees them as text rather than an opaque blob. */
async function toAttachment(f: File): Promise<Attachment | null> {
  const name = f.name;
  if (f.type.startsWith("image/")) {
    return { kind: "image", data_url: await dataUrl(f), name, mime: f.type };
  }
  if (f.type === "application/pdf") {
    return { kind: "pdf", data_url: await dataUrl(f), name, mime: f.type };
  }
  if (f.type.startsWith("text/") || /\.(md|json|csv|log|ya?ml|tsv)$/i.test(name)) {
    return { kind: "text", text: await f.text(), name, mime: f.type || "text/plain" };
  }
  return null;
}

function dataUrl(f: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(f);
  });
}

function sizeOf(list: Attachment[]): number {
  return list.reduce(
    (n, a) => n + ("data_url" in a ? a.data_url.length : a.text.length),
    0,
  );
}
