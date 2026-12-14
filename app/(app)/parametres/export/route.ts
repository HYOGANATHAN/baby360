import { getSessionUser } from "@/lib/auth/dal";
import { RATE_LIMIT_MESSAGE, consumeRateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { parisDayKey } from "@/lib/time";

/**
 * Export des données (RGPD : droit d'accès et portabilité), au format JSON.
 * Lu avec les droits de l'utilisateur : uniquement son foyer et ses favoris.
 * Les fichiers (documents, photos) ne sont pas inclus : seule leur fiche l'est.
 */
const TABLES: { table: string; columns?: string; order: string }[] = [
  { table: "households", order: "id" },
  { table: "household_members", order: "user_id" },
  { table: "profiles", columns: "id, display_name, avatar_color, created_at", order: "id" },
  { table: "household_invitations", columns: "id, email, expires_at, accepted_at, revoked_at, created_at", order: "id" },
  { table: "babies", order: "id" },
  { table: "baby_events", order: "id" },
  { table: "growth_records", order: "id" },
  { table: "breast_milk_stocks", order: "id" },
  { table: "breast_milk_movements", order: "id" },
  { table: "medical_records", order: "id" },
  { table: "medical_documents", order: "id" },
  { table: "appointments", order: "id" },
  { table: "reminders", order: "id" },
  { table: "family_tasks", order: "id" },
  { table: "inventories", order: "id" },
  { table: "inventory_movements", order: "id" },
  { table: "shopping_list_items", order: "id" },
  { table: "expenses", order: "id" },
  { table: "budgets", order: "month" },
  { table: "favorites", order: "id" },
  { table: "household_care_favorites", order: "id" },
  { table: "push_subscriptions", order: "id" },
  { table: "care_contacts", order: "id" },
  { table: "audit_logs", order: "id" },
];
const PAGE = 1000;

export async function GET() {
  const user = await getSessionUser();
  if (!user) return new Response("Connexion requise.", { status: 401, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  if (!(await consumeRateLimit("export"))) {
    return new Response(RATE_LIMIT_MESSAGE, { status: 429, headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": "3600" } });
  }

  const supabase = await createClient();
  const data: Record<string, unknown[]> = {};
  for (const { table, columns, order } of TABLES) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data: page, error } = await supabase
        // Liste fixe de tables : le typage strict par table n'apporte rien ici.
        .from(table as "babies")
        .select(columns ?? "*")
        .order(order as "id")
        .range(from, from + PAGE - 1);
      if (error) {
        return new Response("L'export n'a pas pu être préparé. Réessayez plus tard.", {
          status: 500,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }
      rows.push(...(page ?? []));
      if (!page || page.length < PAGE) break;
    }
    data[table] = rows;
  }

  const now = new Date();
  const body = {
    format: "baby360-export",
    version: 1,
    exported_at: now.toISOString(),
    account: { id: user.id, email: user.email },
    notice:
      "Données de votre compte et de votre foyer dans Baby 360. Les fichiers (documents, photos) ne sont pas inclus : téléchargez-les depuis l'application.",
    data,
  };
  return new Response(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="baby360-export-${parisDayKey(now)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
