import { CheckCircle2Icon } from "lucide-react";
import { type MedicationShortcut, SLOT_LABELS } from "@/lib/health/treatments";
import { GiveDoseButton } from "./give-dose-button";
import { MedicationThumb } from "./medication-thumb";

/** Saisie rapide de l'accueil : un médicament en cours = « Donné » en un clic. */
export function MedicationShortcuts({ items }: { items: MedicationShortcut[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-label="Médicaments en cours" className="mt-3 grid gap-2">
      <h3 className="text-xs font-bold text-muted-foreground">Médicaments en cours</h3>
      <ul className="grid gap-2 sm:grid-cols-2">
        {items.map(({ treatment: t, slot, time, late }) => (
          <li key={t.id} className="flex items-center gap-2.5 rounded-[20px] glass p-2 ring-1 ring-white/70">
            <MedicationThumb treatment={t} />
            <span className="min-w-0 flex-1 text-sm">
              <span className="block truncate font-semibold">{t.name}</span>
              <span className="block text-xs text-muted-foreground">
                {slot ? (
                  <>
                    {SLOT_LABELS[slot]} · {time}
                    {t.dose && ` · ${t.dose}`}
                    {late && <span className="font-semibold text-warn"> · en retard</span>}
                  </>
                ) : (
                  "Tout est donné aujourd'hui"
                )}
              </span>
            </span>
            {slot ? (
              <GiveDoseButton treatmentId={t.id} slot={slot} label={`${t.name}, ${SLOT_LABELS[slot].toLowerCase()}`} className="h-10 px-4" />
            ) : (
              <CheckCircle2Icon className="mr-2 size-5 text-ok" aria-label="Fait" />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
