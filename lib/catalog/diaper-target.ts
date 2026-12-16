import { diaperSizeForWeight } from "@/lib/catalog/azlabs";
import { lmsAt, type Sex } from "@/lib/growth/curves";
import type { LatestWeight } from "@/lib/growth/milk";

/** Une pesée plus ancienne ne dit plus le poids du jour : on se replie sur l'âge. */
const RECENT_DAYS = 30;

export type DiaperTarget = { size: number; kg: number } & ({ source: "measured"; day: string } | { source: "estimated" });

const dayNumber = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
};

/**
 * Taille de couches à chercher : d'après la dernière pesée si elle a moins de
 * 30 jours, sinon d'après le poids médian OMS à cet âge (moyenne des deux
 * sexes si le sexe n'est pas renseigné), sinon d'après la dernière pesée même
 * ancienne. null sans aucun repère.
 */
export function diaperTarget({
  weight,
  ageDays,
  sex,
  todayKey,
}: {
  weight: LatestWeight | null;
  ageDays: number;
  sex: Sex | null;
  todayKey: string;
}): DiaperTarget | null {
  if (weight && dayNumber(todayKey) - dayNumber(weight.day) <= RECENT_DAYS) {
    return { size: diaperSizeForWeight(weight.kg), kg: weight.kg, source: "measured", day: weight.day };
  }
  const medians = (sex ? [sex] : (["male", "female"] as const)).flatMap((s) => {
    const lms = lmsAt("weight", s, ageDays);
    return lms ? [lms[1]] : [];
  });
  if (medians.length) {
    const kg = Math.round((medians.reduce((a, b) => a + b, 0) / medians.length) * 10) / 10;
    return { size: diaperSizeForWeight(kg), kg, source: "estimated" };
  }
  return weight ? { size: diaperSizeForWeight(weight.kg), kg: weight.kg, source: "measured", day: weight.day } : null;
}
