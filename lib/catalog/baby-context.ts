import "server-only";
import { cache } from "react";
import { getCurrentBaby } from "@/lib/auth/dal";
import { computeAge } from "@/lib/baby/age";
import { type MilkType, milkTypeForAge } from "@/lib/catalog/compare-items";
import { type DiaperTarget, diaperTarget } from "@/lib/catalog/diaper-target";
import { getLatestWeightRecord } from "@/lib/growth/queries";
import { formatDate, parisDayKey } from "@/lib/time";

const kgLabel = (kg: number) => `${kg.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} kg`;

/**
 * Repères du bébé affiché pour le comparateur : taille de couches (dernière
 * pesée récente, sinon poids médian à son âge) et formule de lait conseillée.
 * Rien de tout cela ne part vers l'API de prix, sauf le numéro de taille.
 */
export const getBabyShoppingContext = cache(
  async (): Promise<{ firstName: string | null; diaper: DiaperTarget | null; diaperBasis: string | null; milk: MilkType }> => {
    const baby = await getCurrentBaby();
    if (!baby) return { firstName: null, diaper: null, diaperBasis: null, milk: "1" };
    const todayKey = parisDayKey(new Date());
    const ageDays = computeAge(baby.birth_date, todayKey).totalDays;
    const diaper = diaperTarget({
      weight: await getLatestWeightRecord(baby),
      ageDays,
      sex: baby.sex === "male" || baby.sex === "female" ? baby.sex : null,
      todayKey,
    });
    const diaperBasis = !diaper
      ? null
      : diaper.source === "measured"
        ? `pour ${kgLabel(diaper.kg)} (pesée du ${formatDate(diaper.day)})`
        : `d'après le poids moyen à son âge (${kgLabel(diaper.kg)}) : ajoutez une pesée pour plus de précision`;
    return { firstName: baby.first_name, diaper, diaperBasis, milk: milkTypeForAge(ageDays) };
  },
);
