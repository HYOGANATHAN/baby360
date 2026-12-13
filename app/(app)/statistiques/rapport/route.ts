import type { NextRequest } from "next/server";
import { getBabies, getCurrentBaby, requireArea } from "@/lib/auth/dal";
import { getTreatments } from "@/lib/health/treatment-queries";
import { buildTrackingReport, isReportDays, reportFileName, summarizeMedication } from "@/lib/report/tracking-report";
import { createClient } from "@/lib/supabase/server";
import { addDays, parisDayKey } from "@/lib/time";
import { getEventsBetween } from "@/lib/tracking/queries";
import { dailyStats, periodAverages } from "@/lib/tracking/stats";

/**
 * Rapport de suivi en PDF (?jours=7|14|30, ?bebe=<id> facultatif).
 * Mêmes droits que la page Statistiques (espace « suivi ») ; données lues
 * avec la session de l'utilisateur, donc limitées à son foyer par la RLS.
 */
export async function GET(request: NextRequest) {
  await requireArea("suivi");
  const params = request.nextUrl.searchParams;
  const wanted = params.get("bebe");
  const baby = wanted ? (await getBabies()).find((b) => b.id === wanted) : await getCurrentBaby();
  if (!baby) return new Response("Bébé introuvable.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });

  const n = isReportDays(params.get("jours")) ? Number(params.get("jours")) : 7;
  const now = new Date();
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
  const pdf = buildTrackingReport({ baby, stats, avg: periodAverages(stats, todayKey), todayKey, growth, medication, generatedAt: now });
  const fileName = reportFileName(baby.first_name, todayKey);
  return new Response(pdf.buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Content-Length": String(pdf.byteLength),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
