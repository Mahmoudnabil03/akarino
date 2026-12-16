import { cn } from "@/lib/utils";

export function Badge({ children, tone = "neutral", dot = false, className }: { children: React.ReactNode; tone?: "neutral" | "green" | "amber" | "red" | "blue" | "white"; dot?: boolean; className?: string }) {
  return <span className={cn("badge", `badge-${tone}`, className)}>{dot && <span className="dot" aria-hidden="true" />}{children}</span>;
}
