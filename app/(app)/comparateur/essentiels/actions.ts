"use server";

import { revalidatePath } from "next/cache";
import { getAccess, getAppContext, getCurrentBaby, requireUser } from "@/lib/auth/dal";
import { computeAge } from "@/lib/baby/age";
import { diaperFits } from "@/lib/catalog/azlabs";
import { type DiaperTarget, diaperTarget } from "@/lib/catalog/diaper-target";
import { ESSENTIALS } from "@/lib/catalog/essentials";
import { type ExternalOffer, searchExternalPrices } from "@/lib/catalog/external-prices";
import { getLatestWeightRecord } from "@/lib/growth/queries";
import { consumeRateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { formatDate, parisDayKey } from "@/lib/time";

const OFFERS_SHOWN = 6;
const kgLabel = (kg: number) => `${kg.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} kg`;

/** Taille de couches du bébé affiché : dernière pesée récente, sinon poids moyen à son âge. */
async function currentDiaperTarget(): Promise<DiaperTarget | null> {
  const baby = await getCurrentBaby();
  if (!baby) return null;
  const todayKey = parisDayKey(new Date());
  return diaperTarget({
    weight: await getLatestWeightRecord(baby),
    ageDays: computeAge(baby.birth_date, todayKey).totalDays,
    sex: baby.sex === "male" || baby.sex === "female" ? baby.sex : null,
    todayKey,
  });
}

/**
 * Prix en supermarché d'un essentiel (AZ Labs), à la demande de l'utilisateur,
 * classés au prix unitaire. Couches : seulement la taille du bébé ; l'API ne
 * reçoit que « couches bébé taille N », jamais le poids.
 */
export async function externalOffersFor(
  essentialId: string,
): Promise<{ ok: true; offers: ExternalOffer[]; note: string | null } | { ok: false; message: string }> {
  await requireUser();
  const item = ESSENTIALS.find((e) => e.id === essentialId);
  if (!item?.grocery) return { ok: false, message: "Produit inconnu." };
  const target = item.unit === "couche" ? await currentDiaperTarget() : null;
  if (!(await consumeRateLimit("prices"))) return { ok: false, message: "Limite du jour atteinte pour les prix en supermarché. Réessayez demain." };
  const res = await searchExternalPrices(target ? `${item.grocery} taille ${target.size}` : item.grocery, item.unit);
  if (res.ok) {
    if (!target) return { ok: true, offers: res.offers.slice(0, OFFERS_SHOWN), note: null };
    const fitting = res.offers.filter((o) => diaperFits(o, target.kg));
    const basis =
      target.source === "measured"
        ? `Taille ${target.size}, pour ${kgLabel(target.kg)} (pesée du ${formatDate(target.day)}).`
        : `Taille ${target.size}, d'après le poids moyen à cet âge (${kgLabel(target.kg)}) : ajoutez une pesée pour plus de précision.`;
    return fitting.length
      ? { ok: true, offers: fitting.slice(0, OFFERS_SHOWN), note: basis }
      : { ok: true, offers: res.offers.slice(0, OFFERS_SHOWN), note: `${basis} Aucune offre trouvée pour ce poids : vérifiez la taille sur le paquet.` };
  }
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
