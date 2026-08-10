import { CheckIcon, ChevronDownIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "../lib/utils";

export interface PickerOption {
  id: string;
  label: string;
  hint?: string;
  /** Renders the row in the caution colour — for a choice that widens authority. */
  caution?: boolean;
}

/** One menu shape for every "pick one" control in the composer bar.
 *
 * Built on DropdownMenu rather than absolute positioning: the trigger sits inside the
 * InputGroup, which establishes a stacking context, so a hand-rolled `absolute … z-20`
 * panel renders UNDER the transcript. A portalled menu escapes that entirely.
 *
 * Layout follows the reference clients — a quiet section label, one row per option with
 * its consequence underneath, and a check on the active row. No borders between rows;
 * the hover fill carries the structure. */
export function PickerMenu({
  value,
  options,
  onSelect,
  label,
  trigger,
  align = "start",
  className,
}: {
  value: string;
  options: PickerOption[];
  onSelect: (id: string) => void;
  label: string;
  trigger: React.ReactNode;
  align?: "start" | "end";
  className?: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "flex h-6 items-center gap-1 rounded-md px-1.5 text-xs transition-colors outline-hidden",
          "hover:bg-wash focus-visible:ring-2 focus-visible:ring-ring/40",
          className,
        )}
      >
        {trigger}
        <ChevronDownIcon className="size-3 opacity-50" />
      </DropdownMenuTrigger>

      <DropdownMenuContent align={align} className="w-64 p-1">
        {/* Base UI ties GroupLabel to a Group; a bare label throws MenuGroupContext. */}
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-2 py-1 text-[11px] font-normal text-subtle">
            {label}
          </DropdownMenuLabel>
          {options.map((o) => (
          <DropdownMenuItem
            key={o.id}
            onSelect={() => onSelect(o.id)}
            className="items-start gap-2 rounded-lg px-2 py-1.5"
          >
            <span className="flex-1">
              <span
                className={cn(
                  "block text-[13px] leading-5",
                  o.caution ? "text-brand-strong" : "text-ink",
                )}
              >
                {o.label}
              </span>
              {o.hint && (
                <span className="block text-[11px] leading-4 text-subtle">{o.hint}</span>
              )}
            </span>
            {o.id === value && (
              <CheckIcon className="mt-0.5 size-3.5 shrink-0 text-brand" />
            )}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
