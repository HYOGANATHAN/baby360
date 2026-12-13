import Link from "next/link";
import { AlertTriangleIcon, BellRingIcon, TagIcon } from "lucide-react";
import { type MedicationPlan, SLOT_LABELS, doseLabel, formatIn, slotTime } from "@/lib/health/treatments";
import type { ImportantReminder } from "@/lib/reminders";
import { formatDate, formatTime, parisDayKey } from "@/lib/time";
import { GiveDoseButton } from "./give-dose-button";
import { MedicationThumb } from "./medication-thumb";

const TONE = {
  alert: "bg-low-soft",
  warn: "bg-warn-soft",
  info: "bg-white/80",
} as const;

/**
 * Rappels importants du tableau de bord : médicaments à donner et prochaine
 * prise, dates des boîtes de lait, promotions en favori. Rien ne s'affiche s'il n'y a rien.
 */
export function ImportantReminders({ plan, reminders, now }: { plan: MedicationPlan | null; reminders: ImportantReminder[]; now: Date }) {
  const toGive = plan?.toGive ?? [];
  const next = plan?.next ?? null;
  if (!toGive.length && !next && !reminders.length) return null;
  const today = parisDayKey(now);

  return (
    <section aria-labelledby="rappels-importants" className="grid gap-3 rounded-[28px] bg-[linear-gradient(160deg,#e4d9f8,#faf7ff)] p-4 ring-1 ring-white/80 shadow-[var(--glass-shadow)]">
      <h2 id="rappels-importants" className="flex items-center gap-2 font-bold">
        <BellRingIcon className="size-4" aria-hidden /> Rappels importants
      </h2>
      <ul className="grid gap-2">
        {next && (
          <li className="flex items-center gap-3 rounded-3xl bg-white/85 px-4 py-2.5">
            <MedicationThumb treatment={next.treatment} />
            <span className="min-w-0 flex-1 text-sm">
              <span className="font-semibold">Prochain médicament : {doseLabel(next)}</span>
              <span className="block text-xs text-muted-foreground">
                {SLOT_LABELS[next.slot]} à {formatTime(next.at)}
                {next.day !== today && ` le ${formatDate(next.day)}`} · <strong className="text-ink">{formatIn(next.at, now)}</strong>
              </span>
            </span>
          </li>
        )}
        {toGive.map((d) => (
          <li key={`${d.treatment.id}-${d.slot}`} className="flex flex-wrap items-center gap-3 rounded-3xl bg-warn-soft px-4 py-2.5">
            <MedicationThumb treatment={d.treatment} />
            <span className="min-w-0 flex-1 text-sm">
              <span className="font-semibold">À donner : {doseLabel(d)}</span>
              <span className="block text-xs text-muted-foreground">
                {SLOT_LABELS[d.slot]}, prévu à {slotTime(d.treatment, d.slot)}
                {d.treatment.dose && ` · ${d.treatment.dose}`}
              </span>
            </span>
            <GiveDoseButton treatmentId={d.treatment.id} slot={d.slot} label={`${d.treatment.name}, ${SLOT_LABELS[d.slot].toLowerCase()}`} />
          </li>
        ))}
        {reminders.map((r) => {
          const Icon = r.href === "/favoris" ? TagIcon : AlertTriangleIcon;
          return (
            <li key={r.id}>
              <Link href={r.href} className={`flex items-center gap-3 rounded-3xl px-4 py-2.5 hover:ring-1 hover:ring-ink/10 ${TONE[r.tone]}`}>
                <Icon className={`size-4 shrink-0 ${r.tone === "alert" ? "text-low" : r.tone === "warn" ? "text-warn" : "text-sage-strong"}`} aria-hidden />
                <span className="min-w-0 flex-1 text-sm">
                  <span className="font-semibold">{r.title}</span>
                  <span className="block text-xs text-muted-foreground">{r.detail}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
