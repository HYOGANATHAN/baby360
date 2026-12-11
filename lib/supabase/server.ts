import "server-only";

import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";
import { requireSupabaseEnv } from "./env";

/**
 * Client Supabase côté serveur (Server Components, Server Actions, Route Handlers).
 * Il agit avec la session de l'utilisateur : toutes les requêtes passent par RLS.
 * À créer à chaque requête, jamais partagé.
 */
export async function createClient() {
  const { url, key } = requireSupabaseEnv();
  const cookieStore = await cookies();
  // La lecture de session lit l'heure (Date.now) et appelle le réseau : on
  // l'exclut du pré-rendu (préchargement partiel), elle se fait à la requête.
  await io();

  return createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Appelé depuis un Server Component : l'écriture est impossible ici,
          // le proxy (proxy.ts) se charge de rafraîchir la session.
        }
      },
    },
  });
}
