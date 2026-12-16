import "server-only";
import type { getBabies } from "@/lib/auth/dal";
import { getTreatments } from "@/lib/health/treatment-queries";
import { drawTrackingReport, reportFileName, summarizeMedication } from "@/lib/report/tracking-report";
import { createClient } from "@/lib/supabase/server";
import { addDays, parisDayKey } from "@/lib/time";
import { getEventsBetween } from "@/lib/tracking/queries";
import { dailyStats, periodAverages } from "@/lib/tracking/stats";

type Baby = Awaited<ReturnType<typeof getBabies>>[number];

/** Rapport de suivi d'un bébé sur n jours (données lues avec la session : RLS) : PDF et pages SVG de l'aperçu. */
export async function renderTrackingReport(baby: Baby, n: number, now = new Date()) {
  const todayKey = parisDayKey(now);
  // Pas de jours avant la naissance : ils fausseraient les moyennes.
  const days = Array.from({ length: n }, (_, i) => addDays(todayKey, i - (n - 1))).filter((d) => d >= baby.birth_date);
  if (days.length === 0) days.push(todayKey);
  const supabase = await createClient();
  const [events, growthRes, treatments] = await Promise.all([
    getEventsBetween(baby.id, days[0], todayKey),
    supabase.from("growth_records").select("measured_at, weight_kg, length_cm, head_cm").eq("baby_id", baby.id).order("measured_at"),
    getTreatments(baby.id, days[0], todayKey),
  ]);
  const stats = dailyStats(events, days, now);
  const growth = [
    ...(baby.birth_weight_kg || baby.birth_length_cm
      ? [{ day: baby.birth_date, weight: baby.birth_weight_kg, length: baby.birth_length_cm, head: null, birth: true }]
      : []),
    ...(growthRes.data ?? []).map((g) => ({ day: parisDayKey(new Date(g.measured_at)), weight: g.weight_kg, length: g.length_cm, head: g.head_cm })),
  ];
  const medication = summarizeMedication(treatments, events, days, now);
  const doc = drawTrackingReport({ baby, stats, avg: periodAverages(stats, todayKey), todayKey, growth, medication, generatedAt: now });
  return { pdf: doc.toBytes(), pages: doc.toSvgPages(), fileName: reportFileName(baby.first_name, todayKey) };
}
