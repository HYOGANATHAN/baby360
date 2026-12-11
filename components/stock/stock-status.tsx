import { AlertTriangleIcon, CheckCircle2Icon, CircleHelpIcon, CircleSlashIcon, ClockIcon } from "lucide-react";
import { STATUS_LABEL, type StockStatus } from "@/lib/stock";
import { cn } from "@/lib/utils";

const STYLE: Record<StockStatus, { cls: string; icon: typeof ClockIcon }> = {
  ok: { cls: "bg-ok-soft text-ok", icon: CheckCircle2Icon },
  warn: { cls: "bg-warn-soft text-warn", icon: ClockIcon },
  low: { cls: "bg-low-soft text-low", icon: AlertTriangleIcon },
  empty: { cls: "bg-low-soft text-low", icon: CircleSlashIcon },
  unknown: { cls: "bg-muted text-muted-foreground", icon: CircleHelpIcon },
};

/** État du stock : icône + texte + couleur (jamais la couleur seule). */
export function StockStatusBadge({ status }: { status: StockStatus }) {
  const { cls, icon: Icon } = STYLE[status];
  return (
    <span className={cn("inline-flex w-fit items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold", cls)}>
      <Icon className="size-3.5" aria-hidden />
      {STATUS_LABEL[status]}
    </span>
  );
}
