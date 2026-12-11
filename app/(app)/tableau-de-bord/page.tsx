import type { Metadata } from "next";
import Link from "next/link";
import { BabyIcon, DropletsIcon, MilkIcon, MoonIcon } from "lucide-react";
import { BabySwitcher } from "@/components/baby/baby-switcher";
import { NoBabyCard } from "@/components/baby/no-baby-card";
import { Elapsed } from "@/components/tracking/elapsed";
import { QuickAdd } from "@/components/tracking/quick-add";
import { RealtimeRefresh } from "@/components/tracking/realtime-refresh";
import { RunningTimers } from "@/components/tracking/running-timers";
import { AddToListButton } from "@/components/stock/stock-forms";
import { StockStatusBadge } from "@/components/stock/stock-status";
import { Timeline } from "@/components/tracking/timeline";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getAppContext, getBabies, getCurrentBaby } from "@/lib/auth/dal";
import { formatAge } from "@/lib/baby/age";
import { addDays, formatDayRelative, formatDuration, formatTime, parisDayKey } from "@/lib/time";
import { DIAPER_KINDS, summarizeEvent } from "@/lib/tracking/events";
import { getEventsBetween, getRunningTimers } from "@/lib/tracking/queries";
import { getStockLevels } from "@/lib/household/queries";
import { getAppointmentsBetween, getDueReminders } from "@/lib/household/family-queries";
import { ReminderDoneButton } from "@/components/calendar/calendar-forms";
import { APPOINTMENT_KINDS, type AppointmentKind } from "@/lib/calendar";
import { autonomyLabel, formatQuantity, needsAlert, stockStatus, unitFor } from "@/lib/stock";
import { dailyStats, lastFeed } from "@/lib/tracking/stats";

export const metadata: Metadata = { title: "Tableau de bord" };

function Kpi({ icon: Icon, tone, label, value, detail }: { icon: typeof MilkIcon; tone: string; label: string; value: string; detail?: React.ReactNode }) {
  return (
    <Card size="sm">
      <CardContent className="grid gap-2">
        <span className={`grid size-9 place-items-center rounded-xl ${tone}`} aria-hidden>
          <Icon className="size-[18px]" />
        </span>
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="text-xl font-bold tracking-tight">{value}</p>
        {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
      </CardContent>
    </Card>
  );
}

export default async function DashboardPage({ searchParams }: PageProps<"/tableau-de-bord">) {
  const [{ profile, household }, babies, baby, params] = await Promise.all([
    getAppContext(),
    getBabies(),
    getCurrentBaby(),
    searchParams,
  ]);
  const notice =
    params.motdepasse === "modifie" ? "Votre mot de passe a été modifié." : params.bebe === "ajoute" ? "Profil bébé créé : le suivi peut commencer." : null;

  if (!baby) {
    return (
      <>
        <h1 className="mb-6 text-2xl font-bold tracking-tight sm:text-[28px]">Bonjour {profile.display_name}</h1>
        <NoBabyCard />
      </>
    );
  }

  const now = new Date();
  const todayKey = parisDayKey(now);
  const [events, timers, stocks] = await Promise.all([
    getEventsBetween(baby.id, addDays(todayKey, -1), todayKey),
    getRunningTimers(baby.id),
    getStockLevels(household.id),
  ]);
  const [reminders, upcoming] = await Promise.all([
    getDueReminders(household.id, now),
    getAppointmentsBetween(household.id, now, new Date(now.getTime() + 7 * 86_400_000)),
  ]);
  const dueReminders = reminders.filter((r) => parisDayKey(new Date(r.remind_at)) <= todayKey);
  const stockAlerts = stocks.map((st) => ({ ...st, status: stockStatus(st, now) })).filter((st) => needsAlert(st.status));
  const [today] = dailyStats(events, [todayKey], now);
  const feed = lastFeed(events.filter((e) => e.ended_at !== null || e.type === "bottle"));
  const todayEvents = events.filter((e) => e.ended_at !== null || (e.type !== "sleep" && e.type !== "breastfeeding")).filter((e) => parisDayKey(new Date(e.started_at)) === todayKey);
  const diaperDetail = (["wet", "dirty", "mixed"] as const)
    .filter((k) => today[k] > 0)
    .map((k) => `${today[k]} ${DIAPER_KINDS[k].toLowerCase()}`)
    .join(" · ");

  return (
    <>
      <RealtimeRefresh householdId={household.id} tables={["baby_events", "growth_records", "inventory_movements", "reminders", "appointments"]} />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-14 place-items-center rounded-2xl bg-blush text-[#8a3a58]" aria-hidden>
            <BabyIcon className="size-7" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">{baby.first_name}</h1>
            <p className="text-sm text-muted-foreground">
              {formatAge(baby.birth_date, todayKey)} ·{" "}
              <Link href="/bebe" className="font-medium text-sage-strong hover:underline">
                profil
              </Link>
            </p>
          </div>
        </div>
        <BabySwitcher babies={babies} currentId={baby.id} />
      </div>

      {notice && (
        <p className="mb-4 rounded-xl bg-ok-soft px-4 py-3 text-sm font-medium text-ok" role="status">
          {notice}
        </p>
      )}

      <div className="grid gap-5">
        <RunningTimers
          timers={timers.map((t) => ({ id: t.id, type: t.type, started_at: t.started_at, kind: t.data.kind as string | undefined }))}
        />

        {stockAlerts.length > 0 && (
          <section aria-labelledby="alertes-stock" className="grid gap-3 rounded-2xl border border-warn/30 bg-warn-soft/60 p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 id="alertes-stock" className="font-bold">
                Stocks à surveiller
              </h2>
              <Link href="/stocks" className="text-sm font-semibold text-sage-strong hover:underline">
                Stocks →
              </Link>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2">
              {stockAlerts.map((st) => (
                <li key={st.inventory_id} className="grid gap-2 rounded-xl bg-card p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">{st.name}</span>
                    <StockStatusBadge status={st.status} />
                  </div>
                  <p className="text-sm">
                    {formatQuantity(Math.max(0, st.remaining))} {unitFor(st.remaining, st.unit)} · {autonomyLabel(st, now)}
                  </p>
                  <div>
                    <AddToListButton inventoryId={st.inventory_id} name={st.name} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {(dueReminders.length > 0 || upcoming.length > 0) && (
          <section aria-labelledby="a-venir" className="grid gap-3 rounded-2xl border bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 id="a-venir" className="font-bold">
                À venir
              </h2>
              <Link href="/calendrier" className="text-sm font-semibold text-sage-strong hover:underline">
                Calendrier →
              </Link>
            </div>
            {dueReminders.length > 0 && (
              <ul aria-label="Rappels du jour" className="grid gap-2">
                {dueReminders.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-sand/60 px-3 py-2">
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="font-semibold">{r.title}</span>
                      <span className="block text-xs text-muted-foreground">
                        {formatDayRelative(parisDayKey(new Date(r.remind_at)), todayKey)} à {formatTime(new Date(r.remind_at))}
                      </span>
                    </span>
                    <ReminderDoneButton id={r.id} title={r.title} />
                  </li>
                ))}
              </ul>
            )}
            {upcoming.length > 0 && (
              <ul aria-label="Prochains rendez-vous" className="grid gap-1.5">
                {upcoming.slice(0, 3).map((a) => {
                  const start = new Date(a.starts_at);
                  const kind = APPOINTMENT_KINDS[a.kind as AppointmentKind] ?? APPOINTMENT_KINDS.other;
                  return (
                    <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm">
                      <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${kind.tone}`}>{kind.label}</span>
                      <span className="min-w-0 flex-1 font-medium">{a.title}</span>
                      <span className="w-full text-xs text-muted-foreground sm:w-auto">
                        {formatDayRelative(parisDayKey(start), todayKey)} · {formatTime(start)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        <section aria-label="Aujourd'hui en chiffres" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi
            icon={MilkIcon}
            tone="bg-sky text-[#2f5d86]"
            label="Dernier repas"
            value={feed ? summarizeEvent(feed, now).split(" · ")[0] : "—"}
            detail={feed ? <Elapsed from={feed.started_at} serverNow={now.toISOString()} /> : "Aucun repas aujourd'hui"}
          />
          <Kpi
            icon={MilkIcon}
            tone="bg-blush text-[#8a3a58]"
            label="Repas aujourd'hui"
            value={`${today.feeds}`}
            detail={today.bottleMl > 0 ? `${today.bottleMl} ml au biberon` : undefined}
          />
          <Kpi icon={MoonIcon} tone="bg-lavender text-[#5b4791]" label="Sommeil aujourd'hui" value={formatDuration(today.sleepMin)} />
          <Kpi icon={DropletsIcon} tone="bg-sand text-[#7a5a22]" label="Couches aujourd'hui" value={`${today.diapers}`} detail={diaperDetail || undefined} />
        </section>

        <Card>
          <CardHeader>
            <CardTitle>Saisie rapide</CardTitle>
          </CardHeader>
          <CardContent>
            <QuickAdd
              babyId={baby.id}
              runningTypes={timers.map((t) => t.type)}
              types={["bottle", "breastfeeding", "sleep", "diaper"]}
              compact
            />
            <Link href="/suivi" className="mt-3 inline-block text-sm font-semibold text-sage-strong hover:underline">
              Toutes les activités →
            </Link>
          </CardContent>
        </Card>

        <section aria-labelledby="aujourdhui" className="grid gap-3">
          <div className="flex items-center justify-between">
            <h2 id="aujourdhui" className="text-lg font-bold">
              Aujourd&apos;hui
            </h2>
            <Link href="/statistiques" className="text-sm font-semibold text-sage-strong hover:underline">
              Statistiques →
            </Link>
          </div>
          <Timeline events={todayEvents.slice(0, 6)} babyId={baby.id} emptyLabel="Rien d'enregistré aujourd'hui pour l'instant." />
        </section>
      </div>
    </>
  );
}
