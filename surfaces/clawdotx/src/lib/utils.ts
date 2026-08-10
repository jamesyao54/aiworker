import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Merge conditional class lists, letting later Tailwind utilities win over earlier
 *  ones of the same kind (`px-2` + `px-4` → `px-4`, not both). */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
