"use client";

import { TimerIcon } from "lucide-react";
import { formatDuration, formatTime } from "@/lib/time";
import { useClock } from "@/lib/use-clock";
import { cn } from "@/lib/utils";

/**
 * Compte à rebours jusqu'au prochain repas ou change, mis à jour toutes les
 * 15 secondes sans recharger la page. Une fois l'heure passée, il indique le
 * retard. La barre montre le temps écoulé depuis le dernier.
 */
export function Countdown({
  label,
  target,
  intervalMin,
  serverNow,
  source,
}: {
  label: string;
  target: string;
  intervalMin: number;
  serverNow: string;
  source: "reglage" | "habitudes" | "age";
}) {
  const now = useClock(15_000, Date.parse(serverNow)) ?? Date.parse(serverNow);
  const due = Date.parse(target);
  const leftMin = Math.ceil((due - now) / 60_000);
  const late = leftMin <= 0;
  const progress = Math.min(1, Math.max(0, 1 - leftMin / intervalMin));
  return (
    <div className="grid gap-1 rounded-2xl bg-white/75 px-3 py-2 ring-1 ring-white">
      <p className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
        <TimerIcon className="size-3.5" aria-hidden /> {label}
      </p>
      <p className={cn("text-base font-extrabold tracking-tight", late && "text-warn")}>
        {late ? (leftMin === 0 ? "maintenant" : `prévu il y a ${formatDuration(-leftMin)}`) : `dans ${formatDuration(leftMin)}`}
      </p>
      <span className="h-1.5 overflow-hidden rounded-full bg-black/5" aria-hidden>
        <span className={cn("block h-full rounded-full", late ? "bg-warn" : "bg-primary")} style={{ width: `${Math.round(progress * 100)}%` }} />
      </span>
      <p className="text-[11px] leading-tight text-muted-foreground">
        vers {formatTime(new Date(due))} · {source === "reglage" ? `toutes les ${formatDuration(intervalMin)} (profil)` : source === "habitudes" ? "d'après ses habitudes" : "repère pour son âge"}
      </p>
    </div>
  );
}
