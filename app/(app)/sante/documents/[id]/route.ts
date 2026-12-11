import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/dal";
import { signedUrl } from "@/lib/storage";
import { createClient } from "@/lib/supabase/server";

/**
 * Ouvre un document : la fiche est relue avec les droits de l'utilisateur
 * (RLS), puis un lien de 60 secondes est généré. Rien n'est public.
 * ?telecharger=1 force le téléchargement.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/sante/documents/[id]">) {
  const { id } = await ctx.params;
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL("/connexion", request.url));
  if (!z.uuid().safeParse(id).success) return new NextResponse("Document introuvable.", { status: 404 });
  const supabase = await createClient();
  const { data } = await supabase.from("medical_documents").select("title, storage_path, mime_type").eq("id", id).maybeSingle();
  if (!data) return new NextResponse("Document introuvable.", { status: 404 });
  const ext = data.storage_path.split(".").pop();
  const download = request.nextUrl.searchParams.get("telecharger") === "1" ? `${data.title.replace(/[^\p{L}\p{N} _-]/gu, "")}.${ext}` : undefined;
  const url = await signedUrl("medical-documents", data.storage_path, 60, download);
  if (!url) return new NextResponse("Document indisponible.", { status: 404 });
  const res = NextResponse.redirect(url);
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
}
