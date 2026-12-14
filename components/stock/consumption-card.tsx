import { BabyIcon, MilkIcon } from "lucide-react";
import type { Consumption } from "@/lib/stock-consumption";

const fr = (n: number, digits = 0) => n.toLocaleString("fr-FR", { maximumFractionDigits: digits });
/** 1 840 ml → « 1,8 L » ; sous un litre, en ml arrondis à 10. */
const volume = (ml: number) => (ml >= 1000 ? `${fr(ml / 1000, 1)} L` : `${fr(Math.round(ml / 10) * 10)} ml`);
const boxes = (ml: number, mlPerBox: number | null) => {
  if (!mlPerBox) return "";
  const n = ml / mlPerBox;
  return n < 0.1 ? " · moins de 0,1 boîte" : ` · ${fr(n, 1)} boîte${n >= 2 ? "s" : ""}`;
};

function Row({ icon, label, c, format, empty }: { icon: React.ReactNode; label: string; c: Consumption | null; format: (n: number) => string; empty: string }) {
  return (
    <tr className="border-t">
      <th scope="row" className="p-3 text-left font-semibold">
        <span className="inline-flex items-center gap-2">
          {icon}
          {label}
        </span>
      </th>
      {c ? (
        <>
          <td className="p-3 text-right tabular-nums">{format(c.perDay)}</td>
          <td className="p-3 text-right tabular-nums">{format(c.perWeek)}</td>
          <td className="p-3 text-right tabular-nums">{format(c.perMonth)}</td>
        </>
      ) : (
        <td colSpan={3} className="p-3 text-right text-muted-foreground">
          {empty}
        </td>
      )}
    </tr>
  );
}

/** Consommation moyenne de couches et de lait infantile, d'après le suivi (30 derniers jours). */
export function ConsumptionCard({ diapers, formulaMl, mlPerBox }: { diapers: Consumption | null; formulaMl: Consumption | null; mlPerBox: number | null }) {
  const days = Math.max(diapers?.days ?? 0, formulaMl?.days ?? 0);
  return (
    <section aria-labelledby="consommation" className="mb-5 rounded-[28px] glass ring-1 ring-white/70 p-4 sm:p-5">
      <h2 id="consommation" className="text-lg font-bold">
        Consommation moyenne
      </h2>
      <p className="text-sm text-muted-foreground">
        D&apos;après les changes et les biberons de lait infantile notés
        {days > 0 ? (days === 1 ? " aujourd'hui." : ` ces ${days} derniers jours.`) : "."}
      </p>
      <div className="mt-3 overflow-x-auto" role="region" aria-label="Consommation moyenne (défilement horizontal)" tabIndex={0}>
        <table className="w-full min-w-[420px] text-sm">
          <caption className="sr-only">Consommation moyenne par jour, par semaine et par mois</caption>
          <thead>
            <tr className="text-xs text-muted-foreground">
              <th scope="col" className="p-3 text-left font-medium">
                <span className="sr-only">Produit</span>
              </th>
              <th scope="col" className="p-3 text-right font-medium">Par jour</th>
              <th scope="col" className="p-3 text-right font-medium">Par 7 jours</th>
              <th scope="col" className="p-3 text-right font-medium">Par mois</th>
            </tr>
          </thead>
          <tbody>
            <Row
              icon={<BabyIcon aria-hidden className="size-4 text-sage-strong" />}
              label="Couches"
              c={diapers}
              format={(n) => fr(n, n < 10 ? 1 : 0)}
              empty="Aucun change noté ces 30 derniers jours."
            />
            <Row
              icon={<MilkIcon aria-hidden className="size-4 text-[#2f5d86]" />}
              label="Lait infantile"
              c={formulaMl}
              format={(n) => `${volume(n)}${boxes(n, mlPerBox)}`}
              empty="Aucun biberon de lait infantile noté ces 30 derniers jours."
            />
          </tbody>
        </table>
      </div>
      {formulaMl && !mlPerBox && (
        <p className="mt-2 text-xs text-muted-foreground">Indiquez les ml de biberon par boîte dans votre stock de lait pour voir l&apos;équivalent en boîtes.</p>
      )}
    </section>
  );
}
