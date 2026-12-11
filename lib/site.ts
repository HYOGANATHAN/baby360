import "server-only";
import { headers } from "next/headers";
import { getSiteUrl } from "@/lib/supabase/env";

/** Adresse publique de l'application (en-têtes de la requête, sinon configuration). */
export async function requestOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "http";
  return getSiteUrl(host ? `${proto}://${host}` : undefined);
}
