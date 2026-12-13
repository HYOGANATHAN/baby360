import type { Metadata } from "next";
import Link from "next/link";
import { ChartColumnIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { BabySwitcher } from "@/components/baby/baby-switcher";
import { NoBabyCard } from "@/components/baby/no-baby-card";
import { PageHeader } from "@/components/layout/page-header";
import { QuickAdd } from "@/components/tracking/quick-add";
import { RealtimeRefresh } from "@/components/tracking/realtime-refresh";
import { RunningTimers } from "@/components/tracking/running-timers";
import { Timeline } from "@/components/tracking/timeline";
import { buttonVariants } from "@/components/ui/button";
import { getAppContext, getBabies, getCurrentBaby, requireArea } from "@/lib/auth/dal";
import { addDays, formatDayRelative, isDayKey, parisDayKey } from "@/lib/time";
import { getEventsBetween, getRunningTimers } from "@/lib/tracking/queries";
import { readPrises } from "@/lib/tracking/prises";
import { getGivenDoses, getTreatments } from "@/lib/health/treatment-queries";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Suivi bébé" };

export default async function TrackingPage({ searchParams }: PageProps<"/suivi">) {
  await requireArea("suivi");
  const [{ household, members, user }, babies, baby, params] = await Promise.all([
    getAppContext(),
    getBabies(),
    getCurrentBaby(),
    searchParams,
  ]);
  if (!baby) return <NoBabyCard />;

  const todayKey = parisDayKey(new Date());
  const day = isDayKey(params.jour) && params.jour <= todayKey ? params.jour : todayKey;
  const [events, timers, treatments, givenDoses] = await Promise.all([
    getEventsBetween(baby.id, day, day),
    getRunningTimers(baby.id),
    getTreatments(baby.id, todayKey),
    getGivenDoses(baby.id, todayKey),
  ]);
  const names = new Map(members.map((m) => [m.user_id, m.profile?.display_name ?? null]));
  const dayEvents = events
    .filter((e) => e.ended_at !== null || (e.type !== "sleep" && e.type !== "breastfeeding"))
    .filter((e) => parisDayKey(new Date(e.started_at)) === day)
    .map((e) => ({ ...e, author: members.length > 1 && e.created_by ? names.get(e.created_by) : null }));

  return (
    <>
      <RealtimeRefresh householdId={household.id} />
      <PageHeader title={`Suivi de ${baby.first_name}`} description="Touchez une activité pour l'enregistrer.">
        <div className="flex flex-wrap items-center gap-2">
          <BabySwitcher babies={babies} currentId={baby.id} />
          <Link href="/statistiques" className={buttonVariants({ variant: "outline" })}>
            <ChartColumnIcon aria-hidden />
            Statistiques
          </Link>
        </div>
      </PageHeader>

      <div className="grid gap-6">
        <RunningTimers
          timers={timers.map((t) => ({ id: t.id, type: t.type, started_at: t.started_at, kind: t.data.kind as string | undefined, prises: readPrises(t.data) }))}
        />
        <QuickAdd babyId={baby.id} photoAllowed={!user.isAnonymous} withMeasure treatments={treatments} givenDoses={givenDoses} />

        <section aria-labelledby="historique" className="grid gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 id="historique" className="text-lg font-bold">
              {formatDayRelative(day, todayKey)}
            </h2>
            <nav aria-label="Changer de jour" className="flex items-center gap-1">
              <Link
                href={`/suivi?jour=${addDays(day, -1)}`}
                className={buttonVariants({ variant: "outline", size: "icon" })}
                aria-label="Jour précédent"
              >
                <ChevronLeftIcon />
              </Link>
              {day !== todayKey && (
                <Link href="/suivi" className={buttonVariants({ variant: "outline" })}>
                  Aujourd&apos;hui
                </Link>
              )}
              <Link
                href={`/suivi?jour=${addDays(day, 1)}`}
                aria-disabled={day === todayKey}
                tabIndex={day === todayKey ? -1 : undefined}
                className={cn(buttonVariants({ variant: "outline", size: "icon" }), day === todayKey && "pointer-events-none opacity-40")}
                aria-label="Jour suivant"
              >
                <ChevronRightIcon />
              </Link>
            </nav>
          </div>
          <Timeline events={dayEvents} babyId={baby.id} emptyLabel="Aucune activité enregistrée ce jour-là." photoAllowed={!user.isAnonymous} />
        </section>
      </div>
    </>
  );
}
