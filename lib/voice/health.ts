import { MEDICAL_KINDS, MEDICAL_STATUS, type MedicalKind } from "@/lib/health";
import { addDays, formatDate, parisDayKey } from "@/lib/time";
import { type Keyword, flatten, normalizeSpeech, splitOnKeywords } from "./parse";

/**
 * Saisie vocale du dossier de santé : « vaccin hexavalent aujourd'hui »,
 * « allergie aux arachides », « amoxicilline 5 ml matin et soir pendant 7 jours »,
 * ou toute autre phrase (rangée en note). Interprète intégré, sans service
 * externe ; chaque fiche est vérifiée avant d'être enregistrée.
 */

export type HealthDraft = {
  kind: MedicalKind;
  title: string;
  details?: string;
  /** Jour (AAAA-MM-JJ). */
  occurred_on: string;
  status: string | null;
  summary: string;
};

export type HealthVoiceResult = { ok: true; drafts: HealthDraft[] } | { ok: false; message: string };

export const HEALTH_VOICE_EXAMPLES = [
  "Vaccin hexavalent et pneumocoque aujourd'hui",
  "Rappel ROR prévu le 15 mars",
  "Amoxicilline 5 ml matin et soir pendant 7 jours",
  "Allergie aux protéines de lait de vache",
  "Le pédiatre dit que la courbe de poids est bonne",
] as const;

// ----------------------------------------------------------------------------
// Mots-clés (sur le texte aplati : minuscules sans accents)
// ----------------------------------------------------------------------------

const VACCINES: [RegExp, string][] = [
  [/ hexavalent\b/, "Hexavalent (DTCaP-Hib-HepB)"],
  [/ infanrix\b/, "Infanrix Hexa"],
  [/ vaxelis\b/, "Vaxelis"],
  [/ (?:pneumocoques?|prevenar|vaxneuvance)\b/, "Pneumocoque"],
  [/ (?:meningocoque b|bexsero)\b/, "Méningocoque B"],
  [/ (?:meningocoque c|neisvac)\b/, "Méningocoque C"],
  [/ (?:meningocoques? acwy|nimenrix)\b/, "Méningocoque ACWY"],
  [/ (?:ror|priorix|m m r)\b/, "ROR (rougeole, oreillons, rubéole)"],
  [/ bcg\b/, "BCG"],
  [/ (?:rotavirus|rotarix|rotateq)\b/, "Rotavirus"],
  [/ hepatite b\b/, "Hépatite B"],
  [/ (?:beyfortus|nirsevimab)\b/, "Beyfortus (bronchiolite)"],
];

const MEDICATIONS: [RegExp, string][] = [
  [/ doliprane\b/, "Doliprane"],
  [/ paracetamol\b/, "Paracétamol"],
  [/ efferalgan\b/, "Efferalgan"],
  [/ dafalgan\b/, "Dafalgan"],
  [/ (?:ibuprofene|advil|nurofen)\b/, "Ibuprofène"],
  [/ amoxicilline\b/, "Amoxicilline"],
  [/ (?:augmentin|clamoxyl|orelox|josacine|oracilline)\b/, "Antibiotique"],
  [/ (?:zymad|uvedose|vitamine d)\b/, "Vitamine D"],
  [/ (?:fluor|zymafluor)\b/, "Fluor"],
  [/ (?:ventoline|salbutamol)\b/, "Ventoline"],
  [/ (?:celestene|solupred)\b/, "Corticoïde"],
  [/ (?:gaviscon|inexium)\b/, "Anti-reflux"],
  [/ smecta\b/, "Smecta"],
  [/ (?:serum physiologique|physiomer)\b/, "Sérum physiologique"],
  [/ (?:bepanthen|mitosyl|cicalfate|biafine|dexeryl)\b/, "Crème"],
];
// Nom affiché exact quand le produit compte (« Augmentin » plutôt qu'« Antibiotique »)
const PRODUCT_NAME = /(augmentin|clamoxyl|orelox|josacine|oracilline|gaviscon|inexium|celestene|solupred|bepanthen|mitosyl|cicalfate|biafine|dexeryl|zymad|uvedose)/;

const KEYWORDS: Keyword<MedicalKind>[] = [
  { type: "allergy", re: / (?:allergies?|allergiques?|intolerances?|intolerante?s?|aplv)\b/ },
  { type: "vaccination", re: / (?:vaccins?|vaccinee?s?|vaccination|rappels?|injection)\b/ },
  ...VACCINES.map(([re]) => ({ type: "vaccination" as const, re, named: true })),
  { type: "medication", re: / (?:traitements?|antibiotiques?|medicaments?|creme|pommade|sirop)\b/ },
  ...MEDICATIONS.map(([re]) => ({ type: "medication" as const, re, named: true })),
];

// ----------------------------------------------------------------------------
// Dates (sur le texte normalisé : nombres en chiffres)
// ----------------------------------------------------------------------------

const MONTHS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
const pad = (n: number) => String(n).padStart(2, "0");

function addMonths(dayKey: string, months: number): string {
  const [y, m, d] = dayKey.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(Math.min(d, last))}`;
}

function validDay(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null;
}

/** Date dite dans la phrase, ou null. future : la phrase parle d'un rendez-vous à venir. */
export function readDay(s: string, today: string, future: boolean): string | null {
  if (/ avant hier /.test(s)) return addDays(today, -2);
  if (/ apres demain /.test(s)) return addDays(today, 2);
  if (/ hier /.test(s)) return addDays(today, -1);
  if (/ demain /.test(s)) return addDays(today, 1);
  if (/ aujourd hui | ce (?:jour|matin|soir) | am | pm /.test(s)) return today;
  let m = / il y a (\d+) (jours?|semaines?|mois|ans?) /.exec(s);
  if (m) return shift(today, -Number(m[1]), m[2]);
  m = / dans (\d+) (jours?|semaines?|mois|ans?) /.exec(s);
  if (m) return shift(today, Number(m[1]), m[2]);
  if (/ (?:la )?semaine prochaine /.test(s)) return addDays(today, 7);
  if (/ (?:le )?mois prochain /.test(s)) return addMonths(today, 1);
  if (/ (?:la )?semaine derniere /.test(s)) return addDays(today, -7);
  if (/ (?:le )?mois dernier /.test(s)) return addMonths(today, -1);

  const [ty] = today.split("-").map(Number);
  m = new RegExp(String.raw` (1 er|premier|\d{1,2}) (${MONTHS.join("|")})(?: (\d{4}))? `).exec(s);
  if (m) {
    const d = /^\d+$/.test(m[1]) ? Number(m[1]) : 1;
    const month = MONTHS.indexOf(m[2]) + 1;
    return pickYear(m[3] ? Number(m[3]) : null, month, d, today, future, ty);
  }
  m = / (\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))? /.exec(s);
  if (m) {
    const year = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : null;
    return pickYear(year, Number(m[2]), Number(m[1]), today, future, ty);
  }
  return null;
}

function shift(today: string, n: number, unit: string): string {
  if (unit.startsWith("jour")) return addDays(today, n);
  if (unit.startsWith("semaine")) return addDays(today, 7 * n);
  if (unit === "mois") return addMonths(today, n);
  return addMonths(today, 12 * n);
}

/** Sans année : l'année en cours, ou la précédente si la date serait à venir sans être un rendez-vous. */
function pickYear(year: number | null, month: number, day: number, today: string, future: boolean, currentYear: number): string | null {
  if (year !== null) return validDay(year, month, day);
  const sameYear = validDay(currentYear, month, day);
  if (!sameYear) return null;
  if (sameYear > today && !future && sameYear > addDays(today, 31)) return validDay(currentYear - 1, month, day);
  if (sameYear < addDays(today, -183) && future) return validDay(currentYear + 1, month, day);
  return sameYear;
}

// ----------------------------------------------------------------------------
// Textes
// ----------------------------------------------------------------------------

const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Morceau de la phrase d'origine qui suit le mot-clé, jusqu'à un mot d'arrêt. */
function after(original: string, keyword: RegExp, stop: RegExp, max: number): string {
  const flat = ` ${flatten(original)} `;
  const m = keyword.exec(flat);
  if (!m) return "";
  const from = m.index + m[0].length - 1; // positions du texte aplati = positions d'origine + 1
  const restFlat = flat.slice(from + 1);
  const cut = stop.exec(` ${restFlat}`);
  const end = cut ? Math.max(0, cut.index - 1) : restFlat.length;
  return original
    .slice(from, from + end)
    .replace(/^[\s:,'’-]+|[\s.,;:!?'’-]+$/g, "")
    .slice(0, max);
}

const DATE_STOP = String.raw`(?:aujourd hui|hier|avant hier|demain|apres demain|ce matin|ce soir|il y a|dans \d|le \d|le 1er|le premier|la semaine|le mois|depuis|prevue?|fait|faite|a faire)\b`;

function medicationDetails(s: string): string | undefined {
  const parts: string[] = [];
  const dose = / (\d+(?:,\d+)?) (ml|mg|gouttes?|doses?|sachets?|comprimes?|pipettes?|pulverisations?|bouffees?|cuilleres?|dosettes?) /.exec(s);
  if (dose) parts.push(`${dose[1]} ${dose[2].replace(/comprime/, "comprimé").replace(/pulverisation/, "pulvérisation").replace(/bouffee/, "bouffée").replace(/cuillere/, "cuillère")}`);
  const freq =
    / (\d+) fois par jour /.exec(s)?.[0].trim() ??
    / toutes les (\d+) h /.exec(s)?.[0].trim().replace(" h", " heures") ??
    / (matin(?: midi)?(?: et)? soir|matin et midi|au coucher|a la demande|si (?:fievre|douleur|besoin)) /.exec(s)?.[1] ??
    (/ am /.test(s) ? "le matin" : / pm /.test(s) ? "le soir" : undefined);
  if (freq) parts.push(freq.replace("a la demande", "à la demande").replace("fievre", "fièvre"));
  const duration = / pendant (\d+) (jours?|semaines?|mois) /.exec(s);
  if (duration) parts.push(`pendant ${duration[1]} ${duration[2]}`);
  return parts.length ? parts.join(" · ") : undefined;
}

// ----------------------------------------------------------------------------
// Interprétation
// ----------------------------------------------------------------------------

function interpretPart(text: string, kindHint: MedicalKind | undefined, today: string, inheritedDay: string | null): { draft: HealthDraft; explicitDay: string | null } {
  const original = text.trim();
  const flat = ` ${flatten(original)} `;
  const s = normalizeSpeech(original);
  const kind: MedicalKind = /^\s*note\b/.test(flat) ? "note" : (kindHint ?? "note");
  const futureWords = / (?:prevue?s?|a faire|prochaine?|doit|devra|faudra|rendez vous|rdv)\b/.test(s);
  const explicitDay = readDay(s, today, futureWords);
  const occurred_on = explicitDay ?? inheritedDay ?? today;

  let title = "";
  let details: string | undefined;
  let status: string | null = null;
  const stop = new RegExp(String.raw`(?:\s*[,.;]| (?:et|avec|qui|reaction|${DATE_STOP}))`);

  switch (kind) {
    case "vaccination": {
      const named = VACCINES.filter(([re]) => re.test(flat)).map(([, name]) => name);
      title = named[0] ?? capitalize(after(original, / vaccins? (?:contre (?:la |le |les |l )?|du |de la |de l |de |des )?/, stop, 120)) ?? "";
      if (!title) title = "Vaccin";
      if (/ rappels? /.test(flat)) title = `${title} (rappel)`;
      status = futureWords || occurred_on > today ? "planned" : "done";
      break;
    }
    case "medication": {
      const product = PRODUCT_NAME.exec(flat)?.[1];
      const named = MEDICATIONS.find(([re]) => re.test(flat))?.[1];
      title =
        (product ? capitalize(product.replace("celestene", "célestène").replace("uvedose", "uvédose")) : named) ??
        capitalize(after(original, / (?:traitement|medicament)s? (?:de |du |d |contre |pour (?:la |le |les |l )?)?/, stop, 120)) ??
        "";
      if (!title) title = / antibiotique/.test(flat) ? "Antibiotique" : / (?:creme|pommade)/.test(flat) ? "Crème" : / sirop/.test(flat) ? "Sirop" : "Traitement";
      details = medicationDetails(s);
      status = / (?:arretee?|fini|finie|termine|terminee|stop)\b/.test(s) ? "stopped" : "active";
      break;
    }
    case "allergy": {
      if (/ (?:aplv|lait de vache|proteines de lait)\b/.test(flat)) title = "Protéines de lait de vache (APLV)";
      else
        title = capitalize(
          after(
            original,
            / (?:allergies?|allergiques?|intolerances?|intolerante?s?) (?:a la |a l |aux |au |a |de la |de l |du |des |de |contre )?/,
            stop,
            120,
          ),
        );
      if (!title) title = "Allergie";
      const reaction = after(original, / (?:reaction|symptomes?|il fait|elle fait|provoque|avec)\b/, /$^/, 300);
      if (reaction) details = capitalize(reaction);
      status = "active";
      break;
    }
    case "note": {
      const body = capitalize(original.replace(/^\s*note\s*[:,-]?\s*/i, "").trim());
      title = body.length > 120 ? `${body.slice(0, 117).trimEnd()}…` : body;
      if (body.length > 120) details = body.slice(0, 1000);
      break;
    }
  }

  const summary = [
    MEDICAL_KINDS[kind].one,
    title,
    details,
    status && MEDICAL_KINDS[kind].statuses.length > 1 ? MEDICAL_STATUS[status].toLowerCase() : null,
    occurred_on === today ? "aujourd'hui" : occurred_on === addDays(today, -1) ? "hier" : formatDate(occurred_on),
  ]
    .filter(Boolean)
    .join(" · ");
  return { draft: { kind, title: title.slice(0, 120), ...(details ? { details } : {}), occurred_on, status, summary }, explicitDay };
}

/**
 * Fiches de santé d'une phrase. Une date dite une seule fois vaut pour les fiches
 * qui n'en donnent pas ; une phrase sans vaccin, traitement ni allergie devient une note.
 */
export function parseHealthVoice(input: string, now: Date): HealthVoiceResult {
  const original = input.trim();
  if (!original) return { ok: false, message: "Je n'ai rien entendu. Réessayez ou tapez la phrase." };
  const today = parisDayKey(now);
  const isNote = /^\s*note\b/.test(` ${flatten(original)}`.trim());
  const parts = isNote ? [{ text: original, type: "note" as MedicalKind }] : splitOnKeywords(original, KEYWORDS);
  const first = parts.map((p) => ({ part: p, ...interpretPart(p.text, p.type, today, null) }));
  const drafts = first.map((p, i) => {
    if (p.explicitDay) return p.draft;
    const before = first.slice(0, i).reverse().find((q) => q.explicitDay)?.explicitDay;
    const later = first.slice(i + 1).find((q) => q.explicitDay)?.explicitDay;
    const inherited = before ?? later ?? null;
    return inherited ? interpretPart(p.part.text, p.part.type, today, inherited).draft : p.draft;
  });
  return { ok: true, drafts };
}
