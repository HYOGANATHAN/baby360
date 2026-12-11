import { NextResponse, type NextRequest } from "next/server";
import { LOGIN_ROUTE } from "@/lib/auth/routes";
import { createClient } from "@/lib/supabase/server";

/**
 * Déconnecte un compte bloqué par un administrateur, puis renvoie vers la
 * connexion avec un message. Ne déconnecte personne d'autre : un lien piégé
 * vers cette adresse ne peut donc pas fermer la session d'un compte actif.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: blocked } = await supabase.rpc("my_account_blocked");
  if (blocked !== true) return NextResponse.redirect(new URL("/", request.url));
  await supabase.auth.signOut({ scope: "local" });
  return NextResponse.redirect(new URL(`${LOGIN_ROUTE}?compte=bloque`, request.url));
}
