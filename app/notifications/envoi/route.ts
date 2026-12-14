import { createHash, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { runPushTick } from "@/lib/push/send";

/**
 * Tâche planifiée des rappels (pg_cron de Supabase, chaque minute) :
 * POST avec « Authorization: Bearer <CRON_SECRET> ». Sans le bon secret, rien.
 */
export async function POST(request: NextRequest) {
  const expected = process.env.CRON_SECRET;
  if (!expected || expected.length < 32) return Response.json({ error: "Notifications non configurées." }, { status: 503 });
  const given = /^Bearer (.+)$/.exec(request.headers.get("authorization") ?? "")?.[1] ?? "";
  const digest = (v: string) => createHash("sha256").update(v).digest();
  if (!timingSafeEqual(digest(given), digest(expected))) return Response.json({ error: "Accès refusé." }, { status: 401 });

  try {
    const result = await runPushTick(given);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Rappels :", error instanceof Error ? error.message : error);
    return Response.json({ error: "Rappels indisponibles." }, { status: 500 });
  }
}
