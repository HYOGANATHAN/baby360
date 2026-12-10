import "server-only";

import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { LOGIN_ROUTE } from "./routes";

/**
 * Couche d'accès aux données (DAL) : toute page ou action privée passe par
 * ces fonctions. Le proxy ne fait qu'une vérification optimiste ; ici, le
 * jeton est vérifié (getClaims) et les droits sont relus en base.
 */

export type SessionUser = { id: string; email: string | null };

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  const email = typeof data.claims.email === "string" ? data.claims.email : null;
  return { id: data.claims.sub, email };
});

export const requireUser = cache(async (): Promise<SessionUser> => {
  const user = await getSessionUser();
  if (!user) redirect(LOGIN_ROUTE);
  return user;
});

/** Utilisateur, profil, foyer et membres — le foyer est recréé s'il a disparu (accès révoqué). */
export const getAppContext = cache(async () => {
  const user = await requireUser();
  const supabase = await createClient();

  let { data: householdId } = await supabase.rpc("current_household_id");
  if (!householdId) {
    const created = await supabase.rpc("ensure_household", {});
    if (created.error) throw new Error("Impossible de préparer votre foyer.");
    householdId = created.data;
  }

  const [profileRes, householdRes, membersRes] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase.from("households").select("*").eq("id", householdId!).single(),
    supabase.from("household_members").select("*").eq("household_id", householdId!),
  ]);
  if (profileRes.error || householdRes.error) throw new Error("Impossible de charger votre compte.");

  const memberIds = (membersRes.data ?? []).map((m) => m.user_id);
  const { data: memberProfiles } = await supabase
    .from("profiles")
    .select("id, display_name, avatar_color")
    .in("id", memberIds);

  return {
    user,
    profile: profileRes.data,
    household: householdRes.data,
    members: (membersRes.data ?? []).map((m) => ({
      ...m,
      profile: memberProfiles?.find((p) => p.id === m.user_id) ?? null,
    })),
  };
});

/** Espace administrateur : rôle relu en base à chaque requête (pas seulement côté interface). */
export const requireAdmin = cache(async () => {
  const context = await getAppContext();
  if (!context.profile.is_admin) notFound();
  return context;
});
