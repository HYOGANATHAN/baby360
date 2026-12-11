import type { Metadata } from "next";
import Link from "next/link";
import { FileDownIcon } from "lucide-react";
import { BabySwitcher } from "@/components/baby/baby-switcher";
import { NoBabyCard } from "@/components/baby/no-baby-card";
import { PageHeader } from "@/components/layout/page-header";
import { DailyBarChart, GrowthLineChart } from "@/components/stats/charts";
import { CHART_COLORS } from "@/components/stats/colors";
import { RealtimeRefresh } from "@/components/tracking/realtime-refresh";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getAppContext, getBabies, getCurrentBaby, requireArea } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatDayShort, formatDuration, parisDayKey } from "@/lib/time";
import { REPORT_DAYS } from "@/lib/report/tracking-report";
import { getEventsBetween } from "@/lib/tracking/queries";
import { type Period, dailyStats, isPeriod, periodAverages, periodDays } from "@/lib/tracking/stats";
import { cn } from "@/lib/utils";
import { GrowthForm } from "./growth-form";

export const metadata: Metadata = { title: "Statistiques" };

const PERIOD_LABELS: Record<Period, string> = { jour: "Aujourd'hui", semaine: "7 jours", mois: "30 jours" };
const fr = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card size="sm">
      <CardContent>
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="text-xl font-bold tracking-tight">{value}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

export default async function StatsPage({ searchParams }: PageProps<"/statistiques">) {
  await requireArea("suivi");
  const [{ household }, babies, baby, params] = await Promise.all([getAppContext(), getBabies(), getCurrentBaby(), searchParams]);
  if (!baby) return <NoBabyCard />;

  const period: Period = isPeriod(params.periode) ? params.periode : "semaine";
  const now = new Date();
  const todayKey = parisDayKey(now);
  const days = periodDays(period, todayKey);
  const supabase = await createClient();
  const [events, growthRes] = await Promise.all([
    getEventsBetween(baby.id, days[0], todayKey),
    supabase.from("growth_records").select("*").eq("baby_id", baby.id).order("measured_at"),
  ]);
  const stats = dailyStats(events, days, now);
  const avg = periodAverages(stats, todayKey);
  const multiDay = period !== "jour";
  const perDay = multiDay ? " / jour" : "";

  const rows = stats.map((s) => ({
    label: multiDay ? formatDayShort(s.day) : "Aujourd'hui",
    feeds: s.feeds,
    bottleMl: s.bottleMl,
    sleepH: Math.round((s.sleepMin / 60) * 10) / 10,
    wet: s.wet,
    dirty: s.dirty,
    mixed: s.mixed,
  }));

  const growth = [
    ...(baby.birth_weight_kg || baby.birth_length_cm
      ? [{ day: baby.birth_date, weight: baby.birth_weight_kg, length: baby.birth_length_cm, head: null as number | null }]
      : []),
    ...(growthRes.data ?? []).map((g) => ({ day: parisDayKey(new Date(g.measured_at)), weight: g.weight_kg, length: g.length_cm, head: g.head_cm })),
  ];
  const growthRows = (key: "weight" | "length" | "head") =>
    growth.filter((g) => g[key] !== null).map((g) => ({ label: formatDate(g.day).replace(/ \d{4}$/, ""), value: g[key] }));

  return (
    <>
      <RealtimeRefresh householdId={household.id} />
      <PageHeader title={`Statistiques de ${baby.first_name}`} description="Moyennes calculées sur les jours complets.">
        <BabySwitcher babies={babies} currentId={baby.id} />
      </PageHeader>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <nav aria-label="Période" className="inline-flex rounded-full glass ring-1 ring-white/70 p-1">
        {(Object.keys(PERIOD_LABELS) as Period[]).map((p) => (
          <Link
            key={p}
            href={`/statistiques?periode=${p}`}
            aria-current={p === period ? "page" : undefined}
            className={cn(
              "rounded-full px-4 py-2.5 text-sm font-semibold text-muted-foreground",
              p === period && "bg-primary text-primary-foreground shadow-sm",
            )}
          >
            {PERIOD_LABELS[p]}
          </Link>
        ))}
      </nav>
      <form action="/statistiques/rapport" method="get" className="flex flex-wrap items-center gap-2" aria-label="Rapport de suivi en PDF">
        <input type="hidden" name="bebe" value={baby.id} />
        <label htmlFor="rapport-jours" className="text-sm font-medium">
          Rapport PDF
        </label>
        <select
          id="rapport-jours"
          name="jours"
          defaultValue={period === "mois" ? "30" : "7"}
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
      </div>

      <section aria-label="Moyennes" className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={`Repas${perDay}`} value={fr(avg.feedsPerDay)} />
        <Stat label={`Biberons${perDay}`} value={`${fr(avg.bottleMlPerDay)} ml`} />
        <Stat label={`Sommeil${perDay}`} value={formatDuration(avg.sleepMinPerDay)} />
        <Stat label={`Couches${perDay}`} value={fr(avg.diapersPerDay)} hint={multiDay && avg.days === 0 ? "Pas encore de jour complet" : undefined} />
      </section>

      {multiDay && (
        <div className="mb-5 grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Repas par jour</CardTitle>
              <CardDescription>Biberons et tétées</CardDescription>
            </CardHeader>
            <CardContent>
              <DailyBarChart rows={rows} series={[{ key: "feeds", label: "Repas", color: CHART_COLORS.feeds }]} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Lait au biberon par jour</CardTitle>
              <CardDescription>En millilitres</CardDescription>
            </CardHeader>
            <CardContent>
              <DailyBarChart rows={rows} series={[{ key: "bottleMl", label: "Biberons", color: CHART_COLORS.feeds, unit: "ml" }]} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Sommeil par jour</CardTitle>
              <CardDescription>En heures, réparti sur les jours quand il passe minuit</CardDescription>
            </CardHeader>
            <CardContent>
              <DailyBarChart rows={rows} series={[{ key: "sleepH", label: "Sommeil", color: CHART_COLORS.sleep, unit: "h" }]} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Couches par jour</CardTitle>
            </CardHeader>
            <CardContent>
              <DailyBarChart
                stacked
                rows={rows}
                series={[
                  { key: "wet", label: "Mouillées", color: CHART_COLORS.wet },
                  { key: "dirty", label: "Selles", color: CHART_COLORS.dirty },
                  { key: "mixed", label: "Mixtes", color: CHART_COLORS.mixed },
                ]}
              />
            </CardContent>
          </Card>
        </div>
      )}

      <section aria-labelledby="croissance" className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle id="croissance">Croissance</CardTitle>
            <CardDescription>Mesures de {baby.first_name}, sans courbes de référence (prévues plus tard).</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6">
            {growth.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucune mesure pour l&apos;instant.</p>
            ) : (
              ([
                ["weight", "Poids", "kg"],
                ["length", "Taille", "cm"],
                ["head", "Périmètre crânien", "cm"],
              ] as const).map(([key, label, unit]) => {
                const data = growthRows(key);
                if (data.length === 0) return null;
                return (
                  <div key={key}>
                    <h3 className="mb-2 text-sm font-semibold">
                      {label} ({unit})
                    </h3>
                    <GrowthLineChart rows={data} series={{ key: "value", label, color: CHART_COLORS.growth, unit }} />
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Nouvelle mesure</CardTitle>
          </CardHeader>
          <CardContent>
            <GrowthForm babyId={baby.id} todayKey={todayKey} />
          </CardContent>
        </Card>
      </section>
    </>
  );
}
