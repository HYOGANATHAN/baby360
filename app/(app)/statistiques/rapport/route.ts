import type { NextRequest } from "next/server";
import { getBabies, getCurrentBaby, requireArea } from "@/lib/auth/dal";
import { renderTrackingReport } from "@/lib/report/render";
import { isReportDays } from "@/lib/report/tracking-report";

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
  const { pdf, fileName } = await renderTrackingReport(baby, n);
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
