import { cn } from "../lib/utils";

/** The one measure every stacked region shares — transcript, approval, question,
 *  composer. Padding sits OUTSIDE the max-width so each region's content edge lands on
 *  the same pixel; putting it inside makes that region narrower than its neighbours by
 *  twice the padding, which is what had the transcript sitting inboard of the input.
 *
 *  48rem keeps the 14px transcript close to Claude's dense reading measure: wide enough
 *  for tool output and tables without turning CJK paragraphs into long scanning lines. */
export function Column({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className="px-6">
      <div className={cn("mx-auto w-full max-w-[48rem]", className)}>{children}</div>
    </div>
  );
}
