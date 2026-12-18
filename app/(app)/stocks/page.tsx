import type { Metadata } from "next";
import { PackageIcon, RefreshCwIcon } from "lucide-react";
import { SectionTabs, STOCK_TABS } from "@/components/layout/section-tabs";
import { ScanBarcodeButton } from "@/components/stock/barcode-scanner";
import { AddToListButton, NewStockButton, StockActions } from "@/components/stock/stock-forms";
import { StockStatusBadge } from "@/components/stock/stock-status";
import { StockVoiceEntry } from "@/components/stock/stock-voice";
import { RealtimeRefresh } from "@/components/tracking/realtime-refresh";
import { getAppContext, requireArea } from "@/lib/auth/dal";
import { ConsumptionCard } from "@/components/stock/consumption-card";
import { getConsumptionEvents, getRecentMovements, getStockLevels } from "@/lib/household/queries";
import { consumption } from "@/lib/stock-consumption";
import { STOCK_CATEGORIES, autonomyLabel, dailyUse, formatQuantity, unitFor, needsAlert, stockStatus, thresholdLabel, thresholdReached, type StockCategory } from "@/lib/stock";
import { formatTime, parisDayKey, formatDate } from "@/lib/time";
import { stockDateReminders } from "@/lib/reminders";

export const metadata: Metadata = { title: "Stocks" };

const MOVEMENT_LABEL: Record<string, string> = {
  initial: "Quantité de départ",
  purchase: "Achat",
  consumption: "Consommation",
  adjustment: "Recomptage",
};

export default async function StocksPage() {
  await requireArea("stocks");
  const { household } = await getAppContext();
  const now = new Date();
  const today = parisDayKey(now);
  const [stocks, movements, consumptionEvents] = await Promise.all([
    getStockLevels(household.id),
    getRecentMovements(household.id),
    getConsumptionEvents(household.id, now),
  ]);
  const used = consumption(consumptionEvents, now);
  // Équivalent en boîtes : le stock de lait déduit à chaque biberon, sinon le premier qui indique ses ml par boîte
  const mlPerBox = (stocks.find((s) => s.deduct_on_bottle) ?? stocks.find((s) => s.category === "formula" && s.ml_per_unit))?.ml_per_unit ?? null;
  const rows = stocks.map((s) => ({ ...s, status: stockStatus(s, now), perDay: dailyUse(s, now) }));
  const alerts = rows.filter((r) => needsAlert(r.status));

  return (
    <>
      <RealtimeRefresh householdId={household.id} tables={["inventory_movements", "shopping_list_items", "baby_events"]} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">Stocks</h1>
          <p className="text-sm text-muted-foreground">Couches, lingettes, hygiène et lait : ce qu&apos;il reste et pour combien de temps.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ScanBarcodeButton stocks={stocks} />
          <NewStockButton variant="outline" />
        </div>
      </div>
      <SectionTabs label="Stocks et courses" current="/stocks" tabs={STOCK_TABS} />
      <div className="mb-4">
        <StockVoiceEntry stocks={stocks} today={today} />
      </div>

      {alerts.length > 0 && (
        <p className="mb-4 rounded-xl bg-warn-soft px-4 py-3 text-sm text-ink" role="status">
          <strong>{alerts.length === 1 ? "1 stock à surveiller" : `${alerts.length} stocks à surveiller`}</strong> :{" "}
          {alerts.map((a) => a.name).join(", ")}.
        </p>
      )}

      <ConsumptionCard diapers={used.diapers} formulaMl={used.formulaMl} mlPerBox={mlPerBox} />

      {rows.length === 0 ? (
        <div className="grid justify-items-start gap-3 rounded-[28px] glass ring-1 ring-white/70 p-6">
          <span className="grid size-12 place-items-center rounded-2xl bg-sand text-[#7a5a22]" aria-hidden>
            <PackageIcon className="size-6" />
          </span>
          <h2 className="text-lg font-bold">Aucun stock suivi</h2>
          <p className="max-w-prose text-sm text-muted-foreground">
            Photographiez le code-barres d&apos;un paquet de couches, de lingettes ou d&apos;une boîte de lait : le produit s&apos;affiche et le stock se
            crée tout seul. Chaque change et chaque biberon notés le font baisser, et une alerte prévient à 10 % du dernier achat (ou au seuil que vous
            choisissez).
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <ScanBarcodeButton stocks={stocks} />
            <NewStockButton variant="outline" />
          </div>
        </div>
      ) : (
        <ul aria-label="Stocks" className="grid gap-3 md:grid-cols-2">
          {rows.map((s) => (
            <li key={s.inventory_id}>
              <article aria-label={s.name} className="grid h-full gap-3 rounded-[28px] glass ring-1 ring-white/70 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="font-bold">{s.name}</h2>
                    <p className="text-xs text-muted-foreground">
                      {STOCK_CATEGORIES[s.category as StockCategory]?.label ?? s.category}
                      {s.size_label && ` · ${s.size_label}`}
                    </p>
                  </div>
                  <StockStatusBadge status={s.status} />
                </div>
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <p className="text-2xl font-bold tracking-tight">
                    {formatQuantity(Math.max(0, s.remaining))} <span className="text-base font-semibold">{unitFor(s.remaining, s.unit)}</span>
                  </p>
                  <p className="text-sm font-medium">{autonomyLabel(s, now)}</p>
                </div>
                {s.category === "formula" && s.ml_per_unit && s.remaining > 0 && (
                  <p className="-mt-2 text-sm text-muted-foreground">
                    ≈ {formatQuantity(Math.round((s.remaining * s.ml_per_unit) / 10) * 10)} ml de biberon ({formatQuantity(s.ml_per_unit)} ml par boîte)
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  {s.perDay === null ? "Pas de consommation sur les 14 derniers jours." : `≈ ${formatQuantity(s.perDay < 1 ? Math.round(s.perDay * 100) / 100 : Math.round(s.perDay * 10) / 10)} par jour en moyenne (14 derniers jours).`}
                  {s.deduct_on_bottle && (
                    <>
                      {" "}
                      <span className="inline-flex items-center gap-1 font-medium text-sage-strong">
                        <RefreshCwIcon className="size-3" aria-hidden /> Déduit à chaque biberon
                      </span>
                    </>
                  )}
                  {s.deduct_on_diaper_change && (
                    <>
                      {" "}
                      <span className="inline-flex items-center gap-1 font-medium text-sage-strong">
                        <RefreshCwIcon className="size-3" aria-hidden /> Déduit à chaque change
                      </span>
                    </>
                  )}
                  {s.per_diaper_change != null && (
                    <>
                      {" "}
                      <span className="inline-flex items-center gap-1 font-medium text-sage-strong">
                        <RefreshCwIcon className="size-3" aria-hidden /> {formatQuantity(s.per_diaper_change)} par change
                      </span>
                    </>
                  )}
                </p>
                {thresholdLabel(s) && (
                  <p className={`text-xs ${thresholdReached(s) ? "font-semibold text-low" : "text-muted-foreground"}`}>
                    {thresholdReached(s) ? "Seuil atteint · " : ""}
                    {thresholdLabel(s)}
                  </p>
                )}
                {(s.expires_on || s.opened_on) && (
                  <div className="grid gap-1">
                    <p className="text-xs text-muted-foreground">
                      {[s.expires_on && `Péremption : ${formatDate(s.expires_on)}`, s.opened_on && `Ouverte le ${formatDate(s.opened_on)}`].filter(Boolean).join(" · ")}
                    </p>
                    {stockDateReminders([s], today).map((r) => (
                      <p key={r.id} className={`rounded-lg px-2 py-1 text-xs font-medium ${r.tone === "alert" ? "bg-low-soft text-low" : "bg-warn-soft text-warn"}`} role="status">
                        {r.detail}
                      </p>
                    ))}
                  </div>
                )}
                {s.remaining < 0 && (
                  <p className="text-xs text-low">Plus de sorties que d&apos;entrées enregistrées : recomptez pour corriger.</p>
                )}
                <div className="mt-auto flex flex-wrap gap-2">
                  <StockActions stock={s} today={today} />
                  {needsAlert(s.status) && <AddToListButton inventoryId={s.inventory_id} name={s.name} />}
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}

      {movements.length > 0 && (
        <section aria-labelledby="mouvements" className="mt-8">
          <h2 id="mouvements" className="mb-3 text-lg font-bold">
            Derniers mouvements
          </h2>
          <div className="relative overflow-x-auto rounded-[28px] glass ring-1 ring-white/70" tabIndex={0} role="region" aria-label="Tableau des stocks (défilement horizontal)">
            <table className="w-full min-w-[520px] text-left text-sm">
              <caption className="sr-only">Derniers mouvements de stock</caption>
              <thead>
                <tr className="border-b text-xs text-muted-foreground">
                  <th scope="col" className="p-3 font-medium">Date</th>
                  <th scope="col" className="p-3 font-medium">Stock</th>
                  <th scope="col" className="p-3 font-medium">Mouvement</th>
                  <th scope="col" className="p-3 text-right font-medium">Quantité</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((m) => {
                  const at = new Date(m.occurred_at);
                  return (
                    <tr key={m.id} className="border-b last:border-0">
                      <td className="p-3 whitespace-nowrap">
                        {formatDate(parisDayKey(at))} · {formatTime(at)}
                      </td>
                      <td className="p-3">{m.inventory.name}</td>
                      <td className="p-3">
                        {m.baby_event_id
                          ? m.inventory.category === "formula"
                            ? "Biberon"
                            : m.inventory.category === "wipes"
                              ? "Lingettes d'un change"
                              : "Change de couche"
                          : (m.note ?? MOVEMENT_LABEL[m.kind] ?? m.kind)}
                      </td>
                      <td className={`p-3 text-right font-semibold tabular-nums ${m.quantity < 0 ? "text-low" : "text-ok"}`}>
                        {m.quantity > 0 ? "+" : m.quantity < 0 ? "−" : ""}
                        {formatQuantity(Math.abs(m.quantity))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
