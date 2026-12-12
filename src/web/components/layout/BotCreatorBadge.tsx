import { Shield } from "lucide-react";
import { cn } from "@/lib/utils";

export function BotCreatorBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border border-amber-400/40 bg-amber-500/20 px-2.5 py-1 text-[10px] font-bold tracking-wide text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.28)]",
        className
      )}
    >
      <Shield aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      Admin
    </span>
  );
}
