import "server-only";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { type Area, memberAreas } from "@/lib/household/roles";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";
import { LOGIN_ROUTE } from "./routes";

type Row<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
type MemberProfile = Pick<Row<"profiles">, "id" | "display_name" | "avatar_color">;
type Member = Row<"household_members"> & { profile: MemberProfile | null };
/** Réponse de app_context() (migration 0029). */
type AppContextRow = {
  blocked: boolean;
  household_id?: string | null;
  profile?: Row<"profiles"> | null;
  household?: Row<"households"> | null;
  members?: Member[];
  babies?: Row<"babies">[];
};

/**
 * Couche d'accès aux données (DAL) : toute page ou action privée passe par
 * ces fonctions. Le proxy ne fait qu'une vérification optimiste ; ici, le
 * jeton est vérifié (getClaims) et les droits sont relus en base.
 */

/** isAnonymous : essai sans compte (connexion anonyme), jusqu'à la création du compte. */
export type SessionUser = { id: string; email: string | null; isAnonymous: boolean };

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  const email = typeof data.claims.email === "string" ? data.claims.email : null;
  return { id: data.claims.sub, email, isAnonymous: data.claims.is_anonymous === true };
});

export const requireUser = cache(async (): Promise<SessionUser> => {
  const user = await getSessionUser();
  if (!user) redirect(LOGIN_ROUTE);
  return user;
});

/**
 * Utilisateur, profil, foyer, membres et bébés — le foyer est recréé s'il a
 * disparu (accès révoqué). Un seul aller-retour vers la base (app_context) ;
 * l'ancien chemin sert si la fonction manque (migration 0029 pas encore
 * appliquée) ou si le foyer est à créer.
 */
export const getAppContext = cache(async () => {
  const user = await requireUser();
  const supabase = await createClient();

  const fast = await supabase.rpc("app_context");
  if (!fast.error && fast.data) {
    const ctx = fast.data as unknown as AppContextRow;
    // Compte bloqué : la déconnexion (écriture de cookies) se fait dans un gestionnaire de route.
    if (ctx.blocked) redirect("/compte-bloque");
    if (ctx.household_id && ctx.profile && ctx.household) {
      return { user, profile: ctx.profile, household: ctx.household, members: ctx.members ?? [], babies: ctx.babies ?? null };
    }
  }
  return slowAppContext(user, supabase);
});

async function slowAppContext(user: SessionUser, supabase: Awaited<ReturnType<typeof createClient>>) {
  const [currentRes, blockedRes] = await Promise.all([supabase.rpc("current_household_id"), supabase.rpc("my_account_blocked")]);
  if (blockedRes.data === true) {
    // Compte bloqué par un administrateur : la base ne lui montre déjà plus rien.
    // La déconnexion (écriture de cookies) se fait dans un gestionnaire de route.
    redirect("/compte-bloque");
  }
  let householdId = currentRes.data;
  if (!householdId) {
    const created = await supabase.rpc("ensure_household", {});
    // Une requête simultanée a pu créer le foyer entre-temps : on relit.
    householdId = created.error ? (await supabase.rpc("current_household_id")).data : created.data;
    if (!householdId) throw new Error("Impossible de préparer votre foyer.");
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
    babies: null as Row<"babies">[] | null,
  };
}

/** Droits du membre connecté dans son foyer (la base applique les mêmes règles). */
export const getAccess = cache(async () => {
  const { user, members } = await getAppContext();
  const me = members.find((m) => m.user_id === user.id);
  const areas = me ? memberAreas(me) : new Set<Area>();
  return { me, areas, isOwner: me?.role === "owner", canManage: areas.has("gestion") };
});

/** Page d'un domaine : sans le droit, retour au tableau de bord avec une explication. */
export async function requireArea(area: Area) {
  const access = await getAccess();
  if (!access.areas.has(area)) redirect(`/tableau-de-bord?refus=${area}`);
  return access;
}

/** Espace administrateur : rôle relu en base à chaque requête (pas seulement côté interface). */
export const requireAdmin = cache(async () => {
  const context = await getAppContext();
  if (!context.profile.is_admin) notFound();
  return context;
});

/** Cookie (non sensible) mémorisant le bébé affiché quand le foyer en a plusieurs. */
export const CURRENT_BABY_COOKIE = "b360_bebe";

/** Bébés du foyer, du plus âgé au plus jeune (RLS : uniquement ceux du foyer). */
export const getBabies = cache(async () => {
  const { household, babies } = await getAppContext();
  if (babies) return babies;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("babies")
    .select("*")
    .eq("household_id", household.id)
    .order("birth_date", { ascending: true });
  if (error) throw new Error("Impossible de charger les profils bébé.");
  return data;
});

/** Bébé affiché : celui choisi (cookie) s'il appartient au foyer, sinon le premier. */
export const getCurrentBaby = cache(async () => {
  const [babies, cookieStore] = await Promise.all([getBabies(), cookies()]);
  const chosen = cookieStore.get(CURRENT_BABY_COOKIE)?.value;
  return babies.find((b) => b.id === chosen) ?? babies[0] ?? null;
});
