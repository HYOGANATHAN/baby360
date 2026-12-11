import type { Metadata } from "next";
import { SectionTabs, STOCK_TABS } from "@/components/layout/section-tabs";
import { AddMilkButton, MilkActions } from "@/components/stock/milk-forms";
import { RealtimeRefresh } from "@/components/tracking/realtime-refresh";
import { getAppContext, requireArea } from "@/lib/auth/dal";
import { getMilkStocks } from "@/lib/household/queries";
import {
  MILK_STATUS_LABEL,
  MILK_STORAGE,
  type MilkStatus,
  type MilkStorage,
  consumeBeforeLabel,
  formatMl,
  isMilkStorage,
  milkStatus,
  summarizeMilk,
} from "@/lib/milk";
import { formatDayRelative, formatTime, parisDayKey, toParisInputValue } from "@/lib/time";

export const metadata: Metadata = { title: "Lait maternel" };

const STATUS_TONE: Record<MilkStatus, string> = {
  ok: "bg-ok-soft text-ok",
  soon: "bg-warn-soft text-warn",
  expired: "bg-low-soft text-low",
};

export default async function MilkPage() {
  await requireArea("stocks");
  const { household } = await getAppContext();
  const now = new Date();
  const todayKey = parisDayKey(now);
  const stocks = (await getMilkStocks(household.id)).filter((s) => isMilkStorage(s.storage));
  const summary = summarizeMilk(stocks);
  const order: MilkStorage[] = ["fridge", "freezer", "room"];

  return (
    <>
      <RealtimeRefresh householdId={household.id} tables={["breast_milk_movements"]} />
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">Lait maternel</h1>
          <p className="text-sm text-muted-foreground">Contenants tirés, du plus ancien au plus récent : utilisez d&apos;abord le haut de la liste.</p>
        </div>
        <AddMilkButton now={toParisInputValue(now)} />
      </div>
      <SectionTabs label="Stocks et courses" current="/stocks/lait" tabs={STOCK_TABS} />

      <section aria-label="Total en stock" className="mb-6 grid gap-3 sm:grid-cols-3">
        {order.map((st) => (
          <div key={st} className={`rounded-2xl p-4 ${MILK_STORAGE[st].tone}`}>
            <p className="text-sm font-semibold">{MILK_STORAGE[st].label}</p>
            <p className="text-2xl font-bold">{formatMl(summary.byStorage[st].ml)}</p>
            <p className="text-xs text-muted-foreground">
              {summary.byStorage[st].count} contenant{summary.byStorage[st].count > 1 ? "s" : ""}
            </p>
          </div>
        ))}
      </section>

      {stocks.length === 0 ? (
        <p className="rounded-[28px] glass ring-1 ring-white/70 p-6 text-center text-sm text-muted-foreground">
          Aucun lait en stock. Ajoutez un contenant après chaque tirage pour savoir quoi utiliser en premier.
        </p>
      ) : (
        <ul aria-label="Contenants" className="grid gap-3 lg:grid-cols-2">
          {stocks.map((s) => {
            const storage = s.storage as MilkStorage;
            const pumped = new Date(s.pumped_at);
            const status = milkStatus(pumped, storage, now);
            const label = `${formatMl(s.remaining_ml)}, tiré ${formatDayRelative(parisDayKey(pumped), todayKey).toLowerCase()} à ${formatTime(pumped)}`;
            return (
              <li key={s.id}>
                <article aria-label={label} className="grid gap-3 rounded-[28px] glass ring-1 ring-white/70 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-lg font-bold">
                        {formatMl(s.remaining_ml)}
                        {s.remaining_ml < s.volume_ml && <span className="text-sm font-normal text-muted-foreground"> sur {formatMl(s.volume_ml)}</span>}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Tiré {formatDayRelative(parisDayKey(pumped), todayKey).toLowerCase()} à {formatTime(pumped)} · {MILK_STORAGE[storage].label}
                      </p>
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_TONE[status]}`}>{MILK_STATUS_LABEL[status]}</span>
                  </div>
                  <p className="text-sm">
                    {status === "expired" ? "Repère dépassé : " : "À consommer "}
                    {consumeBeforeLabel(pumped, storage, now)}
                  </p>
                  <MilkActions container={{ id: s.id, label, storage, remaining_ml: s.remaining_ml }} />
                </article>
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-6 text-xs text-muted-foreground">
        Repères indicatifs couramment donnés en France pour du lait tiré dans un contenant propre et fermé : 4 heures à température ambiante,
        48 heures au réfrigérateur, 4 mois au congélateur. Ils ne remplacent pas les conseils de votre sage-femme, de la PMI ou du médecin.
      </p>
    </>
  );
}
