import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export function Button({ className, variant = "primary", size, loading, children, disabled, type = "button", ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "amber" | "danger"; size?: "sm" | "lg"; loading?: boolean }) {
  return <button type={type} className={cn("btn", `btn-${variant}`, size && `btn-${size}`, className)} disabled={disabled || loading} {...props}>
    {loading && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />}{children}
  </button>;
}
