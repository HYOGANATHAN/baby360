import type { Metadata } from "next";
import Link from "next/link";
import { BabySwitcher } from "@/components/baby/baby-switcher";
import { NoBabyCard } from "@/components/baby/no-baby-card";
import { PageHeader } from "@/components/layout/page-header";
import { DailyBarChart } from "@/components/stats/charts";
import { GrowthCurveChart } from "@/components/stats/growth-curve";
import { growthCurve, prematureOffsetDays } from "@/lib/growth/curves";
import { dailyMilkGuide, milkGuideText } from "@/lib/growth/milk";
import { computeAge } from "@/lib/baby/age";
import { ReportSendButton, preloadReportContacts } from "@/components/email/report-send";
import { ReportForm } from "@/components/stats/report-form";
import { CHART_COLORS } from "@/components/stats/colors";
import { RealtimeRefresh } from "@/components/tracking/realtime-refresh";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getAppContext, getBabies, getCurrentBaby, requireArea } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { formatDayShort, formatDuration, parisDayKey } from "@/lib/time";
import { getEventsBetween } from "@/lib/tracking/queries";
import { type Period, dailyStats, isPeriod, periodAverages, periodDays } from "@/lib/tracking/stats";
import { cn } from "@/lib/utils";
import { GrowthForm } from "@/components/growth/growth-form";
import { GrowthList } from "@/components/growth/growth-list";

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
  const { areas } = await requireArea("suivi");
  preloadReportContacts(areas);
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
  const sex = baby.sex === "male" || baby.sex === "female" ? baby.sex : null;
  const curve = (key: "weight" | "length" | "head") =>
    growthCurve({
      measure: key,
      sex,
      birthDate: baby.birth_date,
      dueDate: baby.due_date,
      points: growth.filter((g) => g[key] !== null).map((g) => ({ day: g.day, value: Number(g[key]) })),
      todayKey,
    });
  const premature = prematureOffsetDays(baby.birth_date, baby.due_date) > 0;
  const lastWeight = growth.filter((g) => g.weight !== null).at(-1);
  const milkGuide = milkGuideText(
    dailyMilkGuide({
      ageDays: computeAge(baby.birth_date, todayKey).totalDays,
      weight: lastWeight ? { kg: Number(lastWeight.weight), day: lastWeight.day } : null,
      todayKey,
    }),
  );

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
      <div className="flex flex-wrap items-center gap-2">
        <ReportForm babyId={baby.id} defaultDays={period === "mois" ? 30 : 7} idPrefix="stats" />
        <ReportSendButton babyId={baby.id} babyName={baby.first_name} />
      </div>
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
            <CardContent className="grid gap-3">
              <DailyBarChart rows={rows} series={[{ key: "bottleMl", label: "Biberons", color: CHART_COLORS.feeds, unit: "ml" }]} />
              <div className="rounded-xl bg-sky/60 px-3 py-2.5 text-sm" role="note" aria-label="Repère de lait par jour">
                {milkGuide.value ? (
                  <p>
                    Repère pour son âge : <strong>{milkGuide.value}</strong>
                  </p>
                ) : null}
                <p className="text-xs text-muted-foreground">
                  {milkGuide.detail} Ordre de grandeur pour le lait infantile : bébé boit à la demande, au sein comme au biberon. En cas de doute,
                  demandez conseil à votre médecin ou à la PMI.
                </p>
              </div>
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
            <CardDescription>
              Mesures de {baby.first_name} selon son âge
              {premature ? " (âge corrigé jusqu'à 2 ans, né avant terme)" : ""}, sur les courbes de référence de l&apos;OMS.
            </CardDescription>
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
                const c = curve(key);
                if (c.measures.length === 0) return null;
                return (
                  <div key={key}>
                    <h3 className="mb-2 text-sm font-semibold">
                      {label} ({unit})
                    </h3>
                    <GrowthCurveChart title={label} unit={unit} name={baby.first_name} sex={sex} {...c} />
                  </div>
                );
              })
            )}
            {growth.length > 0 && !sex && (
              <p className="rounded-xl bg-muted px-3 py-2.5 text-sm">
                Indiquez le sexe de {baby.first_name} dans <Link href="/bebe" className="font-semibold text-sage-strong underline">son profil</Link> pour
                afficher les courbes de référence.
              </p>
            )}
            {growth.length > 0 && (
              <p className="text-xs text-muted-foreground">
                Repères des standards de croissance de l&apos;OMS (2006). Le carnet de santé français utilise des courbes françaises (2018), proches mais
                pas identiques. Une courbe s&apos;interprète dans la durée, avec votre médecin ou la PMI.
              </p>
            )}
          </CardContent>
        </Card>
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Nouvelle mesure</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-5">
              <GrowthForm babyId={baby.id} todayKey={todayKey} />
              <GrowthList
                records={(growthRes.data ?? []).map((g) => ({
                  id: g.id,
                  day: parisDayKey(new Date(g.measured_at)),
                  weight_kg: g.weight_kg === null ? null : Number(g.weight_kg),
                  length_cm: g.length_cm === null ? null : Number(g.length_cm),
                  head_cm: g.head_cm === null ? null : Number(g.head_cm),
                }))}
              />
            </div>
          </CardContent>
        </Card>
      </section>
    </>
  );
}
