import { z } from "zod";
import { getSessionUser } from "@/lib/auth/dal";
import { signedUrl } from "@/lib/storage";
import { createClient } from "@/lib/supabase/server";

/**
 * Photo d'un médicament : le traitement est relu avec les droits de l'utilisateur,
 * puis redirection vers un lien signé de 5 minutes (le fichier reste privé).
 */
export async function GET(_request: Request, ctx: RouteContext<"/suivi/traitement/[id]/photo">) {
  const { id } = await ctx.params;
  const notFound = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!(await getSessionUser()) || !z.uuid().safeParse(id).success) return notFound();
  const supabase = await createClient();
  const { data } = await supabase.from("treatments").select("photo_path").eq("id", id).maybeSingle();
  if (!data?.photo_path) return notFound();
  const url = await signedUrl("baby-photos", data.photo_path, 300);
  if (!url) return notFound();
  return new Response(null, {
    status: 302,
    headers: { Location: url, "Cache-Control": "private, max-age=240", "Referrer-Policy": "no-referrer" },
  });
}
