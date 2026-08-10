import { cn } from "../lib/utils";

/** Three dots rising in sequence. Staggered by a third of the cycle each, so the motion
 *  reads as a travelling wave rather than three things blinking together. */
export function Loader({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-1", className)} aria-hidden>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="size-1 rounded-full bg-current opacity-30"
          style={{
            animation: "loader-dot 1.2s ease-in-out infinite",
            animationDelay: `${i * 0.4}s`,
          }}
        />
      ))}
    </span>
  );
}
