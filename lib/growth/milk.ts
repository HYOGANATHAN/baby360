/**
 * Repère indicatif de lait infantile par jour, selon l'âge et le dernier poids.
 * - Première semaine : les quantités augmentent chaque jour (conseils de la maternité).
 * - De 7 jours à 6 mois : règle d'Appert, (poids en g / 10) + 200 à 250 ml, sans dépasser 1 litre.
 * - Après 6 mois : environ 500 ml de lait par jour en plus de la diversification
 *   (lait 2e âge, puis lait de croissance après 1 an ; repère du PNNS).
 * Un bébé boit à la demande : ce n'est pas une consigne, seulement un ordre de grandeur.
 */

export type LatestWeight = { kg: number; day: string };

export type MilkGuide =
  | { kind: "first-week" }
  | { kind: "no-weight" }
  | { kind: "appert"; minMl: number; maxMl: number; weight: LatestWeight; stale: boolean }
  | { kind: "diversified"; ml: number; growingUpMilk: boolean };

const APPERT_UNTIL_DAYS = 183; // 6 mois
const MAX_ML = 1000;
const STALE_AFTER_DAYS = 30;

const dayNumber = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
};
const round10 = (v: number) => Math.round(v / 10) * 10;

export function dailyMilkGuide({ ageDays, weight, todayKey }: { ageDays: number; weight: LatestWeight | null; todayKey: string }): MilkGuide {
  if (ageDays < 7) return { kind: "first-week" };
  if (ageDays >= APPERT_UNTIL_DAYS) return { kind: "diversified", ml: 500, growingUpMilk: ageDays >= 365 };
  if (!weight || !(weight.kg > 0)) return { kind: "no-weight" };
  const grams = weight.kg * 1000;
  return {
    kind: "appert",
    minMl: Math.min(MAX_ML, round10(grams / 10 + 200)),
    maxMl: Math.min(MAX_ML, round10(grams / 10 + 250)),
    weight,
    stale: dayNumber(todayKey) - dayNumber(weight.day) > STALE_AFTER_DAYS,
  };
}

const fr = (v: number) => v.toLocaleString("fr-FR", { maximumFractionDigits: 2 });

/** Repère court (« 600 à 650 ml par jour ») et sa justification, ou null s'il n'y a pas de chiffre. */
export function milkGuideText(guide: MilkGuide): { value: string | null; detail: string } {
  switch (guide.kind) {
    case "first-week":
      return { value: null, detail: "Première semaine : les quantités augmentent chaque jour, suivez les conseils de la maternité." };
    case "no-weight":
      return { value: null, detail: "Ajoutez une mesure de poids pour obtenir un repère de lait par jour." };
    case "appert": {
      const value = guide.minMl === guide.maxMl ? `environ ${fr(guide.maxMl)} ml par jour` : `${fr(guide.minMl)} à ${fr(guide.maxMl)} ml par jour`;
      const base = `Règle d'Appert, pour ${fr(guide.weight.kg)} kg`;
      return { value, detail: guide.stale ? `${base} (poids de plus d'un mois : ajoutez une mesure récente).` : `${base}.` };
    }
    case "diversified":
      return {
        value: `environ ${guide.ml} ml par jour`,
        detail: `${guide.growingUpMilk ? "Lait de croissance" : "Lait 2e âge"}, en plus de la diversification (repère du PNNS).`,
      };
  }
}
