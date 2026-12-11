import { FileDownIcon } from "lucide-react";
import { REPORT_DAYS, type ReportDays } from "@/lib/report/tracking-report";

/**
 * Téléchargement du rapport de suivi en PDF (Statistiques, Santé).
 * Formulaire GET simple : fonctionne sans JavaScript ; la route vérifie les droits.
 */
export function ReportForm({ babyId, defaultDays = 7, idPrefix }: { babyId: string; defaultDays?: ReportDays; idPrefix: string }) {
  const selectId = `${idPrefix}-rapport-jours`;
  return (
    <form action="/statistiques/rapport" method="get" className="flex flex-wrap items-center gap-2" aria-label="Rapport de suivi en PDF">
      <input type="hidden" name="bebe" value={babyId} />
      <label htmlFor={selectId} className="text-sm font-medium">
        Rapport PDF
      </label>
      <select
        id={selectId}
        name="jours"
        defaultValue={String(defaultDays)}
        className="h-11 rounded-xl border border-input bg-white/85 px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {REPORT_DAYS.map((n) => (
          <option key={n} value={n}>
            {n} derniers jours
          </option>
        ))}
      </select>
      <button
        type="submit"
        className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-4 text-sm font-semibold text-white shadow-sm hover:bg-ink/90"
      >
        <FileDownIcon className="size-4" aria-hidden /> Télécharger
      </button>
    </form>
  );
}
