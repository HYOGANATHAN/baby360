"use server";

import { revalidatePath } from "next/cache";
import { getAccess, getAppContext, requireUser } from "@/lib/auth/dal";
import { diaperFits } from "@/lib/catalog/azlabs";
import { getBabyShoppingContext } from "@/lib/catalog/baby-context";
import { getBrandPreferences } from "@/lib/catalog/brand-preferences";
import {
  type CompareItemId,
  MILK_TYPES,
  type MilkType,
  compareItem,
  compareQuery,
  isCompareItem,
  isDiaperSizeChoice,
  isMilkType,
  knownBrand,
  offerHasBrand,
} from "@/lib/catalog/compare-items";
import { type ExternalOffer, searchExternalPrices } from "@/lib/catalog/external-prices";
import { consumeRateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

const OFFERS_SHOWN = 8;

export type CompareResult = { ok: true; offers: ExternalOffer[]; notes: string[] } | { ok: false; message: string };
type CompareInput = { item: CompareItemId; size?: number | null; milk?: MilkType | null };

/** Choix vérifiés côté serveur : produit connu, taille 1 à 6, formule de lait connue. */
function readInput(input: CompareInput) {
  if (!input || !isCompareItem(input.item)) return null;
  return {
    item: input.item,
    size: isDiaperSizeChoice(input.size) ? input.size : null,
    milk: isMilkType(input.milk) ? input.milk : null,
  };
}

/**
 * Prix en supermarché d'un produit du comparateur (AZ Labs), avec la marque
 * préférée du foyer, lue en base (pas envoyée par le navigateur). Couches :
 * taille choisie, sinon celle du bébé ; offres d'une autre taille écartées.
 */
export async function compareOffers(raw: CompareInput): Promise<CompareResult> {
  await requireUser();
  const input = readInput(raw);
  if (!input) return { ok: false, message: "Produit inconnu." };
  const [prefs, baby] = await Promise.all([getBrandPreferences(), getBabyShoppingContext()]);
  const brand = knownBrand(input.item, prefs[input.item]);
  const size = input.item === "couches" ? (input.size ?? baby.diaper?.size ?? null) : null;
  const milk = input.item === "lait" ? (input.milk ?? baby.milk) : null;

  if (!(await consumeRateLimit("prices"))) return { ok: false, message: "Limite du jour atteinte pour les prix en supermarché. Réessayez demain." };
  const res = await searchExternalPrices(compareQuery(input.item, { brand, size, milk }), compareItem(input.item).unit);
  if (!res.ok) {
    return {
      ok: false,
      message: res.reason === "quota" ? "Le quota du jour du service de prix est atteint. Réessayez demain." : "Prix en supermarché indisponibles pour le moment.",
    };
  }

  const notes: string[] = [];
  let offers = res.offers;
  if (size) {
    // La taille du bébé se vérifie sur la plage de poids du paquet ; une taille choisie à la main, sur le numéro.
    const fits = (o: ExternalOffer) =>
      baby.diaper && size === baby.diaper.size ? diaperFits(o, baby.diaper.kg) : o.diaperSize === size;
    const sized = offers.filter(fits);
    if (sized.length) offers = sized;
    else notes.push(`Aucune offre trouvée en taille ${size} : vérifiez la taille sur le paquet.`);
  }
  if (brand) {
    const branded = offers.filter((o) => offerHasBrand(o.name, brand));
    if (branded.length) offers = branded;
    else notes.push(`Aucune offre ${brand.label} trouvée : voici les autres marques.`);
  }
  return { ok: true, offers: offers.slice(0, OFFERS_SHOWN), notes };
}

/** Marque préférée d'un produit, partagée par le foyer ; null = toutes les marques. */
export async function setBrandPreference(item: CompareItemId, label: string | null): Promise<{ ok: boolean; message: string }> {
  await requireUser();
  if (!isCompareItem(item)) return { ok: false, message: "Produit inconnu." };
  const brand = label === null ? null : knownBrand(item, label);
  if (label !== null && !brand) return { ok: false, message: "Marque inconnue." };
  const { household } = await getAppContext();
  const supabase = await createClient();
  const { error } = brand
    ? await supabase.from("brand_preferences").upsert({ household_id: household.id, item, brand: brand.label }, { onConflict: "household_id,item" })
    : await supabase.from("brand_preferences").delete().eq("household_id", household.id).eq("item", item);
  if (error) return { ok: false, message: "La marque n'a pas pu être enregistrée." };
  revalidatePath("/comparateur");
  return { ok: true, message: brand ? `${brand.label} : marque préférée du foyer pour ${compareItem(item).label.toLowerCase()}.` : "Toutes les marques." };
}

/** Ajoute le produit choisi à la liste de courses (« Couches Pampers T2 »), s'il n'y est pas déjà. */
export async function addCompareItemToList(raw: CompareInput): Promise<{ ok: boolean; message: string }> {
  const input = readInput(raw);
  if (!input) return { ok: false, message: "Produit inconnu." };
  const [{ household }, { areas }, prefs] = await Promise.all([getAppContext(), getAccess(), getBrandPreferences()]);
  if (!areas.has("stocks")) return { ok: false, message: "Vous n'avez pas accès à la liste de courses." };
  const brand = knownBrand(input.item, prefs[input.item]);
  const item = compareItem(input.item);
  const label = [
    input.item === "lait" ? `Lait ${MILK_TYPES[input.milk ?? "1"].label}` : item.label,
    brand?.label,
    input.item === "couches" && input.size ? `T${input.size}` : null,
  ]
    .filter(Boolean)
    .join(" ");
  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("shopping_list_items")
    .select("id")
    .eq("household_id", household.id)
    .eq("label", label)
    .is("done_at", null)
    .limit(1);
  if (existing?.length) return { ok: true, message: `« ${label} » est déjà sur la liste de courses.` };
  const { error } = await supabase.from("shopping_list_items").insert({ household_id: household.id, label, quantity: null });
  if (error) return { ok: false, message: "L'article n'a pas pu être ajouté." };
  revalidatePath("/stocks/courses");
  return { ok: true, message: `« ${label} » ajouté à la liste de courses.` };
}
