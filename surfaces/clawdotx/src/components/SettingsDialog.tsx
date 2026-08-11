import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2Icon,
  EyeIcon,
  EyeOffIcon,
  LoaderCircleIcon,
  ServerIcon,
  Settings2Icon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  friendlyConnectionError,
  httpBase,
  normalizeConnectionConfig,
  validateConnectionConfig,
  type ConnectionConfig,
} from "@/lib/connection";
import { probeConnection } from "@/lib/api";
import { useStore } from "@/store";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type Feedback = { tone: "success" | "error"; text: string } | null;

export function SettingsDialog({ open, onOpenChange }: Props) {
  const { connection, reconnect, status } = useStore();
  const [draft, setDraft] = useState<ConnectionConfig>(connection);
  const [showToken, setShowToken] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(connection);
    setFeedback(null);
    setShowToken(false);
  }, [connection, open]);

  const preview = useMemo(() => {
    const normalized = normalizeConnectionConfig(draft);
    return normalized.host && normalized.port ? httpBase(normalized) : "等待填写服务地址";
  }, [draft]);

  const validate = () => {
    const error = validateConnectionConfig(draft);
    if (error) setFeedback({ tone: "error", text: error });
    return !error;
  };

  const test = async () => {
    if (!validate()) return;
    setTesting(true);
    setFeedback(null);
    try {
      await probeConnection(normalizeConnectionConfig(draft));
      setFeedback({ tone: "success", text: "连接测试成功，服务端已响应。" });
    } catch (error) {
      setFeedback({ tone: "error", text: friendlyConnectionError(error, draft) });
    } finally {
      setTesting(false);
    }
  };

  const save = async () => {
    if (!validate()) return;
    setSaving(true);
    setFeedback(null);
    const ok = await reconnect(normalizeConnectionConfig(draft), true);
    setFeedback(
      ok
        ? { tone: "success", text: "配置已保存，clawdotX 已重新连接。" }
        : { tone: "error", text: useStore.getState().connectionError || "连接失败，请检查配置。" },
    );
    setSaving(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="grid h-[min(700px,calc(100vh-2rem))] w-[min(900px,calc(100vw-2rem))] grid-cols-[210px_minmax(0,1fr)] max-sm:grid-cols-1">
        <aside className="border-r border-line bg-panel px-4 py-5 max-sm:hidden">
          <div className="px-2 pb-6">
            <p className="text-[11px] font-medium tracking-[0.14em] text-subtle uppercase">Settings</p>
            <p className="mt-1 text-lg font-semibold tracking-tight text-ink">设置</p>
          </div>
          <p className="px-2 pb-2 text-[11px] font-medium text-subtle">栏目</p>
          <button className="flex h-10 w-full items-center gap-2.5 rounded-xl bg-paper px-3 text-sm font-medium text-ink shadow-sm ring-1 ring-line">
            <Settings2Icon className="size-4 text-dim" />
            General
          </button>
        </aside>

        <section className="min-w-0 overflow-y-auto px-8 py-7 max-sm:px-5">
          <div className="pr-10">
            <DialogTitle>General</DialogTitle>
            <DialogDescription className="mt-1">
              管理这个客户端如何连接本地或远端的 clawdotX Server。
            </DialogDescription>
          </div>

          <div className="mt-8 rounded-2xl border border-line bg-paper shadow-sm">
            <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
              <div className="flex gap-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-wash text-dim">
                  <ServerIcon className="size-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-ink">连接服务</h2>
                  <p className="mt-0.5 text-xs leading-5 text-dim">Host、Port 和 token 只在此设备的浏览器中保存。</p>
                </div>
              </div>
              <StatusPill status={status.state} />
            </div>

            <div className="space-y-5 px-5 py-5">
              <div className="grid grid-cols-[minmax(0,1fr)_130px] gap-3 max-sm:grid-cols-1">
                <Field label="Host" hint="IP、域名或 Tailscale 主机名">
                  <Input
                    value={draft.host}
                    onChange={(event) => setDraft({ ...draft, host: event.target.value })}
                    placeholder="100.101.186.112"
                    autoComplete="off"
                    className="h-10 bg-paper px-3"
                  />
                </Field>
                <Field label="Port" hint="Server 监听端口">
                  <Input
                    value={draft.port}
                    onChange={(event) => setDraft({ ...draft, port: event.target.value })}
                    inputMode="numeric"
                    placeholder="8765"
                    autoComplete="off"
                    className="h-10 bg-paper px-3 tabular-nums"
                  />
                </Field>
              </div>

              <Field label="Token" hint="用于 REST 请求和 WebSocket 握手；建议仅在可信设备上保存">
                <div className="relative">
                  <Input
                    value={draft.token}
                    onChange={(event) => setDraft({ ...draft, token: event.target.value })}
                    type={showToken ? "text" : "password"}
                    placeholder="输入服务端 token"
                    autoComplete="off"
                    spellCheck={false}
                    className="h-10 bg-paper pr-10 pl-3 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken((value) => !value)}
                    className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-lg text-subtle transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-brand/35 focus-visible:outline-none"
                    aria-label={showToken ? "隐藏 token" : "显示 token"}
                  >
                    {showToken ? <EyeOffIcon className="size-4" /> : <EyeIcon className="size-4" />}
                  </button>
                </div>
              </Field>

              <div className="rounded-xl bg-panel px-3.5 py-3">
                <p className="text-[11px] font-medium text-subtle">连接地址</p>
                <p className="mt-1 truncate font-mono text-xs text-dim">{preview}</p>
              </div>

              {feedback && (
                <div
                  role="status"
                  className={cn(
                    "flex items-start gap-2 rounded-xl px-3.5 py-3 text-xs leading-5",
                    feedback.tone === "success"
                      ? "bg-emerald-50 text-emerald-800"
                      : "bg-brand-soft text-brand-strong",
                  )}
                >
                  {feedback.tone === "success" && <CheckCircle2Icon className="mt-0.5 size-3.5 shrink-0" />}
                  <span>{feedback.text}</span>
                </div>
              )}
            </div>
          </div>

          <div className="mt-5 flex items-center justify-end gap-2">
            <Button variant="outline" size="lg" onClick={() => void test()} disabled={testing || saving}>
              {testing && <LoaderCircleIcon className="animate-spin" />}
              测试连接
            </Button>
            <Button size="lg" onClick={() => void save()} disabled={testing || saving}>
              {saving && <LoaderCircleIcon className="animate-spin" />}
              保存并连接
            </Button>
          </div>
        </section>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-ink">{label}</span>
      <span className="mt-1 block text-[11px] leading-4 text-subtle">{hint}</span>
      <span className="mt-2 block">{children}</span>
    </label>
  );
}

function StatusPill({ status }: { status: string }) {
  const ready = status === "ready";
  const connecting = status === "connecting";
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium",
        ready
          ? "bg-emerald-50 text-emerald-800"
          : connecting
            ? "bg-amber-50 text-amber-800"
            : "bg-wash text-dim",
      )}
    >
      <span className={cn("size-1.5 rounded-full", ready ? "bg-emerald-600" : connecting ? "bg-amber-600" : "bg-subtle")} />
      {ready ? "已连接" : connecting ? "连接中" : "未连接"}
    </span>
  );
}
