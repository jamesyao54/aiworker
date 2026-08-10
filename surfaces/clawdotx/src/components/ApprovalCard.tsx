import { Button } from "@/components/ui/button";
import { useStore } from "../store";
import { Column } from "./Column";

/** Shown while the engine is parked on `await approver(...)`. Until a decision is sent
 *  the turn cannot advance, so this card owns the screen's attention — coral marks the
 *  one thing the user must act on.
 *
 *  `always_command` is only meaningful for shell calls (the server pins the rule to the
 *  command string), so it is offered only there. */
export function ApprovalCard() {
  const approval = useStore((s) => s.approval);
  const decide = useStore((s) => s.decide);
  if (!approval) return null;

  const isShell = typeof approval.arguments?.command === "string";

  return (
    <div className="shrink-0 border-t border-line bg-brand-soft/60 py-4">
      <Column>
        <div className="mb-2 flex items-baseline gap-2">
          <span className="text-sm font-medium">需要批准</span>
          <code className="font-mono text-xs text-brand-strong">{approval.name}</code>
        </div>

        {approval.reason && (
          <p className="mb-2 text-xs text-dim">{approval.reason}</p>
        )}

        <pre className="mb-3 max-h-40 overflow-auto rounded-xl border border-line bg-paper px-3 py-2 font-mono text-xs leading-5 text-dim">
          {JSON.stringify(approval.arguments, null, 2)}
        </pre>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => decide("once")}>
            允许一次
          </Button>
          <Button size="sm" variant="outline" onClick={() => decide("always_tool")}>
            总是允许此工具
          </Button>
          {isShell && (
            <Button size="sm" variant="outline" onClick={() => decide("always_command")}>
              总是允许此命令
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => decide("deny")}>
            拒绝
          </Button>
        </div>
      </Column>
    </div>
  );
}
