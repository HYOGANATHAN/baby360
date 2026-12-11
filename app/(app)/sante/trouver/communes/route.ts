import { getSessionUser } from "@/lib/auth/dal";
import { communeQuery } from "@/lib/care/search";
import { createClient } from "@/lib/supabase/server";

/**
 * Suggestions de communes pour la barre de recherche de « Trouver un soin ».
 * Lecture de la table communes (données publiques) : aucun appel extérieur.
 */
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Connexion requise." }, { status: 401 });

  const raw = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 80);
  const query = communeQuery(raw);
  if (query.length < 2) return Response.json({ communes: [] });

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_communes", { p_query: query, p_limit: 8 });
  if (error) return Response.json({ error: "Recherche impossible." }, { status: 500 });

  const communes = (data ?? []).map((c) => ({
    code: c.code,
    name: c.name,
    postal_codes: c.postal_codes,
    department: c.department,
  }));
  return Response.json({ communes }, { headers: { "Cache-Control": "private, max-age=300" } });
}
