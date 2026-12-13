/**
 * Prises d'un biberon : un même biberon peut être bu en plusieurs fois
 * (90 ml à 14 h, puis 60 ml à 14 h 40). Chaque prise a son heure et sa quantité ;
 * la quantité du biberon (volume_ml) est leur total.
 */
import { parisDayKey, parisLocalToDate, toParisInputValue } from "@/lib/time";
import { normalizeDecimal } from "@/lib/validation/number";

export type Prise = { at: string; ml: number };
/** Ligne du formulaire : heure « HH:MM » de Paris et quantité saisie. */
export type PriseRow = { time: string; ml: string };

export const MAX_PRISES = 10;
export const MAX_BOTTLE_ML = 400;
const MAX_AFTER_START_MS = 12 * 3_600_000;

/** Prises enregistrées dans les données d'un biberon (liste vide s'il n'y en a pas). */
export function readPrises(data: Record<string, unknown> | null | undefined): Prise[] {
  const raw = data?.prises;
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (p): p is Prise => typeof p === "object" && p !== null && typeof p.at === "string" && typeof p.ml === "number" && !Number.isNaN(Date.parse(p.at)),
  );
}

export const prisesTotal = (prises: ReadonlyArray<{ ml: number }>) => prises.reduce((sum, p) => sum + p.ml, 0);

/** Heure « HH:MM » (Paris) d'une prise. */
export const priseTime = (at: string) => toParisInputValue(new Date(at)).slice(11, 16);

/** « 14:00 · 90 ml, 14:40 · 60 ml » */
export const describePrises = (prises: Prise[]) => prises.map((p) => `${priseTime(p.at)} · ${p.ml} ml`).join(", ");

/**
 * Lignes du formulaire → prises datées. L'heure se rapporte au jour du début du biberon ;
 * une heure plus tôt que le début est comprise comme le lendemain (biberon après minuit).
 */
export function parsePriseRows(rows: unknown, startedAt: Date): { ok: true; prises: Prise[] } | { ok: false; error: string } {
  if (!Array.isArray(rows)) return { ok: false, error: "Prises illisibles." };
  if (rows.length > MAX_PRISES) return { ok: false, error: `${MAX_PRISES} prises au maximum.` };
  const day = parisDayKey(startedAt);
  const prises: Prise[] = [];
  for (const [i, row] of rows.entries()) {
    const label = `Prise ${i + 1}`;
    const r = (row ?? {}) as Partial<Record<keyof PriseRow, unknown>>;
    const time = typeof r.time === "string" ? r.time.match(/^(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/) : null;
    if (!time) return { ok: false, error: `${label} : indiquez l'heure.` };
    const ml = Number(normalizeDecimal(String(r.ml ?? "")));
    if (r.ml === "" || !Number.isFinite(ml) || ml < 1 || ml > MAX_BOTTLE_ML) {
      return { ok: false, error: `${label} : quantité entre 1 et ${MAX_BOTTLE_ML} ml.` };
    }
    let at = parisLocalToDate(`${day}T${time[1]}:${time[2]}`);
    if (!at) return { ok: false, error: `${label} : heure invalide.` };
    if (at.getTime() < startedAt.getTime() - 60_000) at = new Date(at.getTime() + 86_400_000);
    if (at.getTime() - startedAt.getTime() > MAX_AFTER_START_MS) {
      return { ok: false, error: `${label} : l'heure est avant le début du biberon.` };
    }
    prises.push({ at: at.toISOString(), ml: Math.round(ml) });
  }
  prises.sort((a, b) => a.at.localeCompare(b.at));
  if (prisesTotal(prises) > MAX_BOTTLE_ML) return { ok: false, error: `Total des prises : ${MAX_BOTTLE_ML} ml au maximum.` };
  return { ok: true, prises };
}
