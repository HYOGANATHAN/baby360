/**
 * Texte entendu par la reconnaissance vocale du navigateur, reconstruit à
 * chaque résultat depuis la liste complète (jamais par ajouts successifs).
 *
 * Chrome sur Android, en écoute continue, renvoie souvent des résultats
 * cumulés (« biberon de 120 », puis « biberon de 120 ml à 14 h ») ou deux fois
 * le même résultat final : on garde la version la plus longue, sans doublon.
 * Les morceaux sont séparés par une espace (« 120 ml » + « à 14 h »).
 */
export type SpeechChunk = { transcript: string; isFinal: boolean };

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const startsWith = (long: string, short: string) => long.toLowerCase().startsWith(short.toLowerCase());

function merge(parts: string[], next: string): string[] {
  const t = clean(next);
  if (!t) return parts;
  const last = parts.at(-1);
  if (last === undefined) return [t];
  if (same(last, t) || startsWith(last, t)) return parts; // répété, ou version plus courte
  if (startsWith(t, last)) return [...parts.slice(0, -1), t]; // version cumulée plus longue
  // Version cumulée de toute la phrase (« biberon de 120 ml » + « couche »  →  « biberon de 120 ml couche »)
  const all = parts.join(" ");
  if (startsWith(t, all)) return [t];
  if (startsWith(all, t)) return parts;
  return [...parts, t];
}

export function mergeTranscript(results: ArrayLike<SpeechChunk>): { final: string; interim: string; text: string } {
  let finals: string[] = [];
  let interims: string[] = [];
  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    if (r.isFinal) finals = merge(finals, r.transcript);
    else interims = merge(interims, r.transcript);
  }
  const final = finals.join(" ");
  let interim = interims.join(" ");
  // Résultat provisoire qui reprend déjà le texte final : seule la suite compte.
  if (final && startsWith(interim, final)) interim = clean(interim.slice(final.length));
  else if (final && startsWith(final, interim)) interim = "";
  return { final, interim, text: clean(`${final} ${interim}`) };
}
