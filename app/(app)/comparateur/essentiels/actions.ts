"use server";

import { revalidatePath } from "next/cache";
import { getAccess, getAppContext, requireUser } from "@/lib/auth/dal";
import { ESSENTIALS } from "@/lib/catalog/essentials";
import { type ExternalOffer, searchExternalPrices } from "@/lib/catalog/external-prices";
import { consumeRateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

/** Prix en supermarché d'un essentiel (AZ Labs), à la demande de l'utilisateur. */
export async function externalOffersFor(essentialId: string): Promise<{ ok: true; offers: ExternalOffer[] } | { ok: false; message: string }> {
  await requireUser();
  const item = ESSENTIALS.find((e) => e.id === essentialId);
  if (!item?.grocery) return { ok: false, message: "Produit inconnu." };
  if (!(await consumeRateLimit("prices"))) return { ok: false, message: "Limite du jour atteinte pour les prix en supermarché. Réessayez demain." };
  const res = await searchExternalPrices(item.grocery);
  if (res.ok) return res;
  return {
    ok: false,
    message: res.reason === "quota" ? "Le quota du jour du service de prix est atteint. Réessayez demain." : "Prix en supermarché indisponibles pour le moment.",
  };
}

/** Ajoute un essentiel à la liste de courses (s'il n'y est pas déjà). */
export async function addEssentialToList(essentialId: string): Promise<{ ok: boolean; message: string }> {
  const item = ESSENTIALS.find((e) => e.id === essentialId);
  if (!item) return { ok: false, message: "Produit inconnu." };
  const [{ household }, { areas }] = await Promise.all([getAppContext(), getAccess()]);
  if (!areas.has("stocks")) return { ok: false, message: "Vous n'avez pas accès à la liste de courses." };
  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("shopping_list_items")
    .select("id")
    .eq("household_id", household.id)
    .eq("label", item.name)
    .is("done_at", null)
    .limit(1);
  if (existing?.length) return { ok: true, message: "Déjà sur la liste de courses." };
  const { error } = await supabase.from("shopping_list_items").insert({ household_id: household.id, label: item.name, quantity: null });
  if (error) return { ok: false, message: "L'article n'a pas pu être ajouté." };
  revalidatePath("/stocks/courses");
  return { ok: true, message: "Ajouté à la liste de courses." };
}
