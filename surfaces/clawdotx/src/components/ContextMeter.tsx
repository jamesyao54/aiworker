import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useStore } from "../store";
import { fmtTokens } from "../lib/usage";
import { cn } from "../lib/utils";

/** Context fill + cumulative token spend.
 *
 * The bar tracks the LAST round-trip's prompt size against the model's window — it does
 * not accumulate, because each turn re-sends the whole thread. When it approaches full
 * the backend auto-compacts (a `compacted` notice lands in the transcript), so this is
 * an early warning rather than a hard limit.
 *
 * Portalled like the other menus: an absolutely-positioned panel would render under the
 * transcript, since the InputGroup around it establishes a stacking context. */
export function ContextMeter() {
  const { usage, model, contextWindows } = useStore();
  if (!usage.context) return null;

  const window = contextWindows[model] ?? 0;
  const pct = window ? Math.min(100, (usage.context / window) * 100) : 0;
  const tone =
    pct >= 85 ? "bg-brand-strong" : pct >= 60 ? "bg-brand" : "bg-dim/50";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex h-6 items-center gap-1.5 rounded-md px-1.5 text-[11px] text-subtle transition-colors outline-hidden hover:bg-wash hover:text-dim"
        title="Context usage"
      >
        {window > 0 && (
          <span className="h-1 w-10 overflow-hidden rounded-full bg-wash">
            <span
              className={cn("block h-full rounded-full transition-all", tone)}
              style={{ width: `${Math.max(2, pct)}%` }}
            />
          </span>
        )}
        <span className="font-mono">
          {fmtTokens(usage.context)}
          {window > 0 && ` / ${fmtTokens(window)}`}
        </span>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-56 p-1">
        {/* Base UI ties GroupLabel to a Group; a bare label throws MenuGroupContext. */}
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-2 py-1 text-[11px] font-normal text-subtle">
            Context
          </DropdownMenuLabel>
          <Row label="Used" value={fmtTokens(usage.context)} />
          {window > 0 && (
            <Row label="Window" value={`${fmtTokens(window)} · ${pct.toFixed(0)}%`} />
          )}
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-2 py-1 text-[11px] font-normal text-subtle">
            Session total
          </DropdownMenuLabel>
          <Row label="Input" value={fmtTokens(usage.inputTotal)} />
          <Row label="Output" value={fmtTokens(usage.outputTotal)} />
          {usage.cacheReadTotal > 0 && (
            <Row label="Cache hit" value={fmtTokens(usage.cacheReadTotal)} />
          )}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between px-2 py-1 text-xs">
      <span className="text-dim">{label}</span>
      <span className="font-mono text-ink">{value}</span>
    </div>
  );
}
