"use server";

import { revalidatePath } from "next/cache";
import { getAccess, getAppContext, requireUser } from "@/lib/auth/dal";
import { diaperFits, mergeOffers } from "@/lib/catalog/azlabs";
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
  MAX_BRANDS,
  isMilkType,
  knownBrands,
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
 * Prix en supermarché d'un produit du comparateur (AZ Labs), avec les marques
 * préférées du foyer, lues en base (pas envoyées par le navigateur) : une
 * recherche par marque, en parallèle, puis les offres fusionnées et classées.
 * Couches : taille choisie, sinon celle du bébé ; offres d'une autre taille écartées.
 */
export async function compareOffers(raw: CompareInput): Promise<CompareResult> {
  await requireUser();
  const input = readInput(raw);
  if (!input) return { ok: false, message: "Produit inconnu." };
  const [prefs, baby] = await Promise.all([getBrandPreferences(), getBabyShoppingContext()]);
  const brands = knownBrands(input.item, prefs[input.item]);
  const size = input.item === "couches" ? (input.size ?? baby.diaper?.size ?? null) : null;
  const milk = input.item === "lait" ? (input.milk ?? baby.milk) : null;

  // Une recherche par marque (ou une seule, toutes marques) ; chacune compte dans la limite du jour.
  const searches = brands.length ? brands : [null];
  for (let i = 0; i < searches.length; i++) {
    if (!(await consumeRateLimit("prices"))) return { ok: false, message: "Limite du jour atteinte pour les prix en supermarché. Réessayez demain." };
  }
  const unit = compareItem(input.item).unit;
  const results = await Promise.all(searches.map((brand) => searchExternalPrices(compareQuery(input.item, { brand, size, milk }), unit)));
  const found = results.flatMap((r) => (r.ok ? [r.offers] : []));
  if (!found.length) {
    return {
      ok: false,
      message: results.some((r) => !r.ok && r.reason === "quota")
        ? "Le quota du jour du service de prix est atteint. Réessayez demain."
        : "Prix en supermarché indisponibles pour le moment.",
    };
  }

  const notes: string[] = [];
  if (found.length < results.length) notes.push("Une partie des marques n'a pas pu être cherchée : réessayez plus tard.");
  let offers = mergeOffers(found);
  if (size) {
    // La taille du bébé se vérifie sur la plage de poids du paquet ; une taille choisie à la main, sur le numéro.
    const fits = (o: ExternalOffer) =>
      baby.diaper && size === baby.diaper.size ? diaperFits(o, baby.diaper.kg) : o.diaperSize === size;
    const sized = offers.filter(fits);
    if (sized.length) offers = sized;
    else notes.push(`Aucune offre trouvée en taille ${size} : vérifiez la taille sur le paquet.`);
  }
  if (brands.length) {
    const branded = offers.filter((o) => brands.some((b) => offerHasBrand(o.name, b)));
    const missing = brands.filter((b) => !branded.some((o) => offerHasBrand(o.name, b))).map((b) => b.label);
    if (branded.length) offers = branded;
    if (!branded.length) notes.push(`Aucune offre ${list(missing)} trouvée : voici les autres marques.`);
    else if (missing.length) notes.push(`Aucune offre ${list(missing)} trouvée pour ce choix.`);
  }
  return { ok: true, offers: offers.slice(0, OFFERS_SHOWN), notes };
}

/** « Pampers », « Pampers ou Huggies », « Pampers, Huggies ou Joone ». */
const list = (labels: string[]) => (labels.length < 2 ? (labels[0] ?? "") : `${labels.slice(0, -1).join(", ")} ou ${labels.at(-1)}`);

/** Marques préférées d'un produit (3 au plus), partagées par le foyer ; liste vide = toutes les marques. */
export async function setBrandPreferences(item: CompareItemId, labels: string[]): Promise<{ ok: boolean; message: string }> {
  await requireUser();
  if (!isCompareItem(item) || !Array.isArray(labels)) return { ok: false, message: "Produit inconnu." };
  if (labels.length > MAX_BRANDS) return { ok: false, message: `${MAX_BRANDS} marques au plus.` };
  const brands = knownBrands(item, labels);
  if (brands.length !== new Set(labels).size) return { ok: false, message: "Marque inconnue." };
  const { household } = await getAppContext();
  const supabase = await createClient();
  const { error } = brands.length
    ? await supabase
        .from("brand_preferences")
        .upsert({ household_id: household.id, item, brands: brands.map((b) => b.label) }, { onConflict: "household_id,item" })
    : await supabase.from("brand_preferences").delete().eq("household_id", household.id).eq("item", item);
  if (error) return { ok: false, message: "Les marques n'ont pas pu être enregistrées." };
  revalidatePath("/comparateur");
  const what = compareItem(item).label.toLowerCase();
  return {
    ok: true,
    message: brands.length
      ? `Marques préférées du foyer pour ${what} : ${brands.map((b) => b.label).join(", ")}.`
      : `Toutes les marques pour ${what}.`,
  };
}

/** Ajoute le produit choisi à la liste de courses (« Couches Pampers T2 »), s'il n'y est pas déjà. */
export async function addCompareItemToList(raw: CompareInput): Promise<{ ok: boolean; message: string }> {
  const input = readInput(raw);
  if (!input) return { ok: false, message: "Produit inconnu." };
  const [{ household }, { areas }, prefs] = await Promise.all([getAppContext(), getAccess(), getBrandPreferences()]);
  if (!areas.has("stocks")) return { ok: false, message: "Vous n'avez pas accès à la liste de courses." };
  const brands = knownBrands(input.item, prefs[input.item]);
  const item = compareItem(input.item);
  const label = [
    input.item === "lait" ? `Lait ${MILK_TYPES[input.milk ?? "1"].label}` : item.label,
    brands.length ? list(brands.map((b) => b.label)) : null,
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
