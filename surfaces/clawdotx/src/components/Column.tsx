import { cn } from "../lib/utils";

/** The one measure every stacked region shares — transcript, approval, question,
 *  composer. Padding sits OUTSIDE the max-width so each region's content edge lands on
 *  the same pixel; putting it inside makes that region narrower than its neighbours by
 *  twice the padding, which is what had the transcript sitting inboard of the input.
 *
 *  42rem, not 48: at 14px a wider column runs past ~50 CJK characters a line, where the
 *  eye starts losing the return sweep. Size and measure move together. */
export function Column({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className="px-6">
      <div className={cn("mx-auto w-full max-w-[42rem]", className)}>{children}</div>
    </div>
  );
}
