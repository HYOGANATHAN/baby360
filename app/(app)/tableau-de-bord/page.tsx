import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRightIcon, BellIcon, DropletsIcon, MilkIcon, MoonIcon } from "lucide-react";
import { BabyAvatar } from "@/components/baby/baby-avatar";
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
import { getAccess, getAppContext, getBabies, getCurrentBaby } from "@/lib/auth/dal";
import { AREAS, isArea } from "@/lib/household/roles";
import { Countdown } from "@/components/tracking/countdown";
import { computeAge, formatAge } from "@/lib/baby/age";
import { nextDiaper, nextFeed } from "@/lib/tracking/rhythm";
import { addDays, formatDayRelative, formatDuration, formatTime, parisDayKey } from "@/lib/time";
import { DIAPER_KINDS, bottleRanks, isRunning, summarizeEvent } from "@/lib/tracking/events";
import { readPrises } from "@/lib/tracking/prises";
import { getEventsBetween, getRunningTimers } from "@/lib/tracking/queries";
import { getStockLevels } from "@/lib/household/queries";
import { getAppointmentsBetween, getDueReminders } from "@/lib/household/family-queries";
import { ReminderDoneButton } from "@/components/calendar/calendar-forms";
import { APPOINTMENT_KINDS, type AppointmentKind } from "@/lib/calendar";
import { autonomyLabel, formatQuantity, needsAlert, stockStatus, unitFor } from "@/lib/stock";
import { dailyStats, lastFeed } from "@/lib/tracking/stats";
import { dailyMilkGuide, milkGuideText } from "@/lib/growth/milk";
import { getLatestWeightRecord } from "@/lib/growth/queries";
import { ImportantReminders } from "@/components/health/important-reminders";
import { getFavoritePromotions, getGivenDoses, getTreatments } from "@/lib/health/treatment-queries";
import { medicationPlan } from "@/lib/health/treatments";
import { byTone, promotionReminders, stockDateReminders } from "@/lib/reminders";

export const metadata: Metadata = { title: "Tableau de bord" };

const KPI_STYLE = {
  sky: { card: "bg-[linear-gradient(160deg,#d3eafb,#f5fbff)]", icon: "text-[#2f5d86]" },
  blush: { card: "bg-[linear-gradient(160deg,#fbd6e3,#fff5f8)]", icon: "text-[#8a3a58]" },
  lavender: { card: "bg-[linear-gradient(160deg,#e4d9f8,#faf7ff)]", icon: "text-[#5b4791]" },
  sand: { card: "bg-[linear-gradient(160deg,#f6e6c8,#fffaf1)]", icon: "text-[#7a5a22]" },
} as const;

/** Tuile chiffrée en dégradé pastel ; toute la tuile mène aux statistiques. */
function Kpi({
  icon: Icon,
  tone,
  label,
  value,
  detail,
  aside,
  className,
}: {
  icon: typeof MilkIcon;
  tone: keyof typeof KPI_STYLE;
  label: string;
  value: string;
  detail?: React.ReactNode;
  /** Compte à rebours : à droite quand la tuile est assez large, dessous sinon. */
  aside?: React.ReactNode;
  className?: string;
}) {
  const style = KPI_STYLE[tone];
  return (
    <Link
      href="/statistiques"
      className={`@container group relative grid content-start gap-1.5 rounded-[28px] p-4 pb-12 ring-1 ring-white/80 shadow-[var(--glass-shadow)] transition hover:-translate-y-0.5 ${style.card} ${className ?? ""}`}
    >
      <span className={`grid size-10 place-items-center rounded-2xl bg-white/75 ${style.icon}`} aria-hidden>
        <Icon className="size-5" />
      </span>
      <span className="mt-1 text-xs font-semibold text-muted-foreground">{label}</span>
      <span className="text-2xl font-extrabold tracking-tight">{value}</span>
      {detail && <span className="text-xs text-muted-foreground">{detail}</span>}
      {aside && <span className="mt-2 block @[18rem]:absolute @[18rem]:top-4 @[18rem]:right-4 @[18rem]:mt-0 @[18rem]:w-[48%]">{aside}</span>}
      <span className="absolute right-3 bottom-3 grid size-9 place-items-center rounded-full bg-white/85 text-ink shadow-sm transition group-hover:bg-ink group-hover:text-white" aria-hidden>
        <ArrowUpRightIcon className="size-4" />
      </span>
    </Link>
  );
}

/** Page refusée faute de droit : explication, sans révéler son contenu. */
function RefusalNotice({ area }: { area: unknown }) {
  if (!isArea(area)) return null;
  return (
    <p className="mb-4 rounded-xl bg-warn-soft px-4 py-3 text-sm font-medium text-warn" role="status">
      Vous n&apos;avez pas accès à « {AREAS[area].label} ». Un membre qui gère le foyer peut vous l&apos;ouvrir depuis la page{" "}
      <Link href="/famille" className="underline">
        Famille
      </Link>
      .
    </p>
  );
}

export default async function DashboardPage({ searchParams }: PageProps<"/tableau-de-bord">) {
  const [{ profile, household, user }, { areas }, babies, baby, params] = await Promise.all([
    getAppContext(),
    getAccess(),
    getBabies(),
    getCurrentBaby(),
    searchParams,
  ]);
  const notice =
    params.compte === "cree"
      ? "Votre compte est créé : toutes les saisies de l'essai sont gardées."
      : params.motdepasse === "modifie" ? "Votre mot de passe a été modifié." : params.bebe === "ajoute" ? "Profil bébé créé : le suivi peut commencer." : null;
  const canTrack = areas.has("suivi");
  const canPlan = areas.has("calendrier");

  if (!baby) {
    return (
      <>
        <h1 className="mb-6 text-[26px] font-extrabold tracking-tight sm:text-[30px]">Bonjour {profile.display_name} 👋</h1>
        <RefusalNotice area={params.refus} />
        {canTrack ? (
          <NoBabyCard />
        ) : (
          <p className="rounded-[28px] glass p-6 text-sm text-muted-foreground ring-1 ring-white/70">Aucun bébé n&apos;est encore enregistré dans ce foyer.</p>
        )}
      </>
    );
  }

  const now = new Date();
  const todayKey = parisDayKey(now);
  // Domaines fermés : aucune requête (la base ne renverrait rien de toute façon).
  const [events, timers, stocks, reminders, upcoming, weight, treatments, givenDoses, favoritePromos] = await Promise.all([
    canTrack ? getEventsBetween(baby.id, addDays(todayKey, -1), todayKey) : Promise.resolve([]),
    canTrack ? getRunningTimers(baby.id) : Promise.resolve([]),
    areas.has("stocks") ? getStockLevels(household.id) : Promise.resolve([]),
    canPlan ? getDueReminders(household.id, now) : Promise.resolve([]),
    canPlan ? getAppointmentsBetween(household.id, now, new Date(now.getTime() + 7 * 86_400_000)) : Promise.resolve([]),
    canTrack ? getLatestWeightRecord(baby) : Promise.resolve(null),
    canTrack ? getTreatments(baby.id, todayKey) : Promise.resolve([]),
    canTrack ? getGivenDoses(baby.id, todayKey) : Promise.resolve([]),
    user.isAnonymous ? Promise.resolve([]) : getFavoritePromotions(),
  ]);
  const medPlan = canTrack ? medicationPlan(treatments, givenDoses, now) : null;
  const importantReminders = [...stockDateReminders(stocks, todayKey), ...promotionReminders(favoritePromos, todayKey)].sort(byTone);
  const dueReminders = reminders.filter((r) => parisDayKey(new Date(r.remind_at)) <= todayKey);
  const stockAlerts = stocks.map((st) => ({ ...st, status: stockStatus(st, now) })).filter((st) => needsAlert(st.status));
  const [today] = dailyStats(events, [todayKey], now);
  const ageDays = computeAge(baby.birth_date, todayKey).totalDays;
  const milkGuide = milkGuideText(dailyMilkGuide({ ageDays, weight, todayKey }));
  const feedRhythm = nextFeed(events, ageDays, baby.feed_interval_min);
  const diaperRhythm = nextDiaper(events, ageDays, baby.diaper_interval_min);
  const feed = lastFeed(events.filter((e) => !isRunning(e)));
  const todayEvents = events.filter((e) => !isRunning(e)).filter((e) => parisDayKey(new Date(e.started_at)) === todayKey);
  const diaperDetail = (["wet", "dirty", "mixed"] as const)
    .filter((k) => today[k] > 0)
    .map((k) => `${today[k]} ${DIAPER_KINDS[k].toLowerCase()}`)
    .join(" · ");

  return (
    <>
      <RealtimeRefresh householdId={household.id} tables={["baby_events", "growth_records", "treatments", "inventory_movements", "reminders", "appointments"]} />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <BabyAvatar baby={baby} />
          <div>
            <p className="text-xs font-medium text-muted-foreground">Bonjour {profile.display_name.split(" ")[0]} 👋</p>
            <h1 className="text-[26px] leading-tight font-extrabold tracking-tight sm:text-[30px]">{baby.first_name}</h1>
            <p className="text-sm text-muted-foreground">
              {formatAge(baby.birth_date, todayKey)}
              {canTrack && (
                <>
                  {" · "}
                  <Link href="/bebe" className="font-medium text-sage-strong hover:underline">
                    profil
                  </Link>
                </>
              )}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <BabySwitcher babies={babies} currentId={baby.id} />
          {canPlan && (
            <Link
            href="/calendrier"
            className="glass relative grid size-11 place-items-center rounded-full ring-1 ring-white/80 hover:bg-white"
            aria-label={dueReminders.length ? `Rappels du jour : ${dueReminders.length}` : "Calendrier et rappels"}
          >
            <BellIcon className="size-5" aria-hidden />
            {dueReminders.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 grid min-w-5 place-items-center rounded-full bg-[#c2185b] px-1 text-[11px] font-bold text-white" aria-hidden>
                {dueReminders.length}
              </span>
            )}
            </Link>
          )}
        </div>
      </div>

      <RefusalNotice area={params.refus} />

      {notice && (
        <p className="mb-4 rounded-xl bg-ok-soft px-4 py-3 text-sm font-medium text-ok" role="status">
          {notice}
        </p>
      )}

      <div className="grid gap-5">
        <ImportantReminders plan={medPlan} reminders={importantReminders} now={now} />

        {/* Saisie rapide : c'est le geste le plus fréquent. */}
        {canTrack && (
          <Card>
            <CardHeader>
              <CardTitle>Saisie rapide</CardTitle>
            </CardHeader>
            <CardContent>
              <QuickAdd
                babyId={baby.id}
                types={["bottle", "breastfeeding", "sleep", "diaper"]}
                compact
                photoAllowed={!user.isAnonymous}
              />
              <Link href="/suivi" className="mt-3 inline-block text-sm font-semibold text-sage-strong hover:underline">
                Toutes les activités →
              </Link>
            </CardContent>
          </Card>
        )}

        {canTrack && (
          <RunningTimers
            timers={timers.map((t) => ({ id: t.id, type: t.type, started_at: t.started_at, kind: t.data.kind as string | undefined, prises: readPrises(t.data) }))}
          />
        )}

        {stockAlerts.length > 0 && (
          <section aria-labelledby="alertes-stock" className="grid gap-3 rounded-[28px] bg-[linear-gradient(160deg,#fbe9c6,#fff8ea)] p-4 ring-1 ring-white/80 shadow-[var(--glass-shadow)]">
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
                <li key={st.inventory_id} className="grid gap-2 rounded-3xl bg-white/80 p-3">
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
          <section aria-labelledby="a-venir" className="grid gap-3 rounded-[28px] glass ring-1 ring-white/70 p-4">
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
                  <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-3xl bg-[linear-gradient(160deg,#fbd6e3,#fff5f8)] px-4 py-2.5">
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

        {canTrack && (
          <>
        <section aria-label="Aujourd'hui en chiffres" className="grid grid-cols-2 gap-3">
          <Kpi
            icon={MilkIcon}
            tone="sky"
            label="Dernier repas"
            className="col-span-2 sm:col-span-1"
            value={feed ? summarizeEvent(feed, now).split(" · ")[0] : "—"}
            detail={feed ? <Elapsed from={feed.started_at} serverNow={now.toISOString()} /> : "Aucun repas aujourd'hui"}
            aside={
              feedRhythm.next && (
                <Countdown
                  label="Prochain repas"
                  target={feedRhythm.next.toISOString()}
                  intervalMin={feedRhythm.intervalMin}
                  source={feedRhythm.source}
                  serverNow={now.toISOString()}
                />
              )
            }
          />
          <Kpi
            icon={DropletsIcon}
            tone="sand"
            label="Couches aujourd'hui"
            className="col-span-2 sm:col-span-1"
            value={`${today.diapers}`}
            detail={diaperDetail || undefined}
            aside={
              diaperRhythm.next && (
                <Countdown
                  label="Prochain change"
                  target={diaperRhythm.next.toISOString()}
                  intervalMin={diaperRhythm.intervalMin}
                  source={diaperRhythm.source}
                  serverNow={now.toISOString()}
                />
              )
            }
          />
          <Kpi
            icon={MilkIcon}
            tone="blush"
            label="Repas aujourd'hui"
            value={`${today.feeds}`}
            detail={
              today.bottleMl > 0 || milkGuide.value ? (
                <>
                  {today.bottleMl > 0 && `${today.bottleMl} ml au biberon`}
                  {today.bottleMl > 0 && milkGuide.value && " · "}
                  {milkGuide.value && <span title={milkGuide.detail}>repère : {milkGuide.value}</span>}
                </>
              ) : undefined
            }
          />
          <Kpi icon={MoonIcon} tone="lavender" label="Sommeil aujourd'hui" value={formatDuration(today.sleepMin)} />
        </section>

        <section aria-labelledby="aujourdhui" className="grid gap-3">
          <div className="flex items-center justify-between">
            <h2 id="aujourdhui" className="text-lg font-bold">
              Aujourd&apos;hui
            </h2>
            <Link href="/statistiques" className="text-sm font-semibold text-sage-strong hover:underline">
              Statistiques →
            </Link>
          </div>
          <Timeline events={todayEvents.slice(0, 6)} ranks={bottleRanks(events)} babyId={baby.id} emptyLabel="Rien d'enregistré aujourd'hui pour l'instant." photoAllowed={!user.isAnonymous} />
        </section>
          </>
        )}
      </div>
    </>
  );
}
