import mark from "../assets/clawdot-mark.svg";
import { cn } from "../lib/utils";

/** The brand mark.
 *
 * Imported through Vite rather than referenced as `/clawdot-mark.svg`: the build runs
 * with `base: "./"` (needed for the tauri:// origin later), under which an absolute
 * public path resolves against the wrong root. The import gives a URL that is correct
 * in dev, in a served build, and in the desktop shell.
 *
 * Rendered as <img>, not inlined: the artwork carries its own two brand colours, so it
 * must not inherit currentColor the way a monochrome icon would. */
export function Logo({ className }: { className?: string }) {
  return (
    <img
      src={mark}
      alt="虾点 Clawdot"
      draggable={false}
      className={cn("size-6 select-none", className)}
    />
  );
}
