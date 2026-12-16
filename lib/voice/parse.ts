import { addDays, formatDuration, formatTime, parisDayKey, parisLocalToDate, toParisInputValue } from "@/lib/time";
import { EVENT_META, type EventType } from "@/lib/tracking/events";

/**
 * Saisie vocale : interprète intégré (sans service externe) d'une phrase
 * française dictée ou tapée — « biberon de 120 ml à 14 h 30 », « couche pipi
 * et caca il y a 10 minutes », « sieste de 13 h à 14 h 30 »… Le résultat
 * pré-remplit le formulaire habituel : rien n'est enregistré sans confirmation.
 */

export type VoiceDraft = {
  type: EventType;
  /** Valeurs pour <input type="datetime-local"> (heure de Paris). */
  started_at: string;
  ended_at?: string;
  data: Record<string, string | number>;
  /** Ce qui a été compris, en clair (« Biberon · 120 ml · à 14:30 »). */
  summary: string;
};

export type VoiceResult = { ok: true; draft: VoiceDraft } | { ok: false; message: string };
export type VoiceMultiResult = { ok: true; drafts: VoiceDraft[] } | { ok: false; message: string };

export const VOICE_EXAMPLES = [
  "Biberon de 120 ml à 14 h 30",
  "Couche pipi et caca il y a 10 minutes",
  "Sieste de 13 h à 14 h 30",
  "Tétée 10 minutes à gauche et 5 à droite",
  "Température 38,2",
  "Doliprane 2,5 ml à 20 h",
  "À 7 h biberon de 150 ml et couche mixte",
] as const;

const MINUTE = 60_000;
/** Une heure dite un peu en avance (« à 14 h » à 13 h 55) est ramenée à maintenant. */
const FUTURE_TOLERANCE = 10 * MINUTE;

// ----------------------------------------------------------------------------
// Normalisation : minuscules sans accents, nombres en chiffres, unités courtes
// ----------------------------------------------------------------------------

const NUMBER_WORDS: Record<string, number> = {
  zero: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9,
  dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16,
  vingt: 20, vingts: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60, cent: 100, cents: 100,
};

/** « cent vingt » → 120, « quatre vingt dix » → 90, « trente huit cinq » → « 38 5 ». */
function wordsToDigits(text: string): string {
  const tokens = text.split(" ");
  const out: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    if (!(tokens[i] in NUMBER_WORDS)) {
      out.push(tokens[i]);
      i++;
      continue;
    }
    let value = 0;
    let last = -1;
    let j = i;
    while (j < tokens.length) {
      const t = tokens[j];
      if (t === "et" && j > i && ["un", "une", "onze"].includes(tokens[j + 1] ?? "")) {
        j++;
        continue;
      }
      if (!(t in NUMBER_WORDS)) break;
      const v = NUMBER_WORDS[t];
      if (v < 10 && last >= 0 && last < 10) break; // « huit cinq » : deux nombres
      if (v === 100) value = (value || 1) * 100;
      else if (v === 20 && last === 4) value += 76; // quatre-vingt(s)
      else value += v;
      last = v;
      j++;
    }
    out.push(String(value));
    i = j;
  }
  return out.join(" ");
}

export function normalizeSpeech(input: string): string {
  let s = input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/(\d{1,2}):(\d{2})(?!\d)/g, "$1 h $2") // « 14:30 » (dictée de l'iPhone)
    .replace(/(\d)[.,](\d)/g, "$1,$2")
    .replace(/(\d{2}) ?° ?(\d)(?!\d)/g, "$1,$2") // « 38°5 »
    .replace(/°c?/g, " degres ")
    .replace(/[’'`-]/g, " ")
    .replace(/[.!?;:()"«»]/g, " ")
    .replace(/,(?!\d)/g, " ")
    .replace(/(\d)([a-z])/g, "$1 $2")
    .replace(/([a-z])(\d)/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
  s = ` ${wordsToDigits(s)} `;
  s = s
    .replace(/ (\d+) virgule (\d+) /g, " $1,$2 ")
    .replace(/ (?:heures?|hrs?) /g, " h ")
    .replace(/ (?:minutes?|mins?|mn) /g, " min ")
    .replace(/ (?:millilitres?|mls?) /g, " ml ")
    .replace(/ (?:centilitres?|cls?) /g, " cl ")
    .replace(/ 1 demi h /g, " 30 min ")
    .replace(/ (\d+) h et demie? /g, " $1 h 30 ")
    .replace(/ (\d+) h et quart /g, " $1 h 15 ")
    .replace(/ (\d+) h moins le quart /g, (_, h) => ` ${Number(h) - 1} h 45 `)
    .replace(/ (?:de l |l )?apres midi /g, " pm ")
    .replace(/ (?:du|le|ce) soir /g, " pm ")
    .replace(/ (?:du|le|ce) matin /g, " am ")
    .replace(/ midi et demie? /g, " 12 h 30 ")
    .replace(/ midi /g, " 12 h ")
    .replace(/ minuit /g, " 0 h ");
  return s.replace(/\s+/g, " ");
}

// ----------------------------------------------------------------------------
// Heures, durées
// ----------------------------------------------------------------------------

type Ctx = { now: Date; dayOffset: number | null; meridiem: "am" | "pm" | null };

/** Heures possibles pour « 3 h » : 3 h ou 15 h, sauf précision (matin, après-midi, soir). */
function hoursFor(h: number, ctx: Ctx, ambiguous: boolean): number[] {
  if (ctx.meridiem === "pm" && h < 12) return [h + 12];
  if (ctx.meridiem === "am") return [h % 12];
  return ambiguous && h > 0 && h < 12 ? [h, h + 12] : [h];
}

const atClock = (day: string, h: number, m: number) => parisLocalToDate(`${day}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
const latest = (dates: (Date | null)[]) => {
  const ok = dates.filter((d): d is Date => d !== null);
  return ok.length ? new Date(Math.max(...ok.map((d) => d.getTime()))) : null;
};

/** Heure dite → instant : la plus récente possible, aujourd'hui ou hier. */
function resolveClock(h: number, m: number, ctx: Ctx): Date | null {
  if (h > 23 || m > 59) return null;
  const hours = hoursFor(h, ctx, ctx.dayOffset === null);
  const today = parisDayKey(ctx.now);
  const days = ctx.dayOffset !== null ? [addDays(today, ctx.dayOffset)] : [today, addDays(today, -1)];
  const best = latest(
    days.flatMap((day) => hours.map((hr) => atClock(day, hr, m))).filter((d) => d !== null && (ctx.dayOffset !== null || d.getTime() <= ctx.now.getTime() + FUTURE_TOLERANCE)),
  );
  return best && best > ctx.now ? new Date(ctx.now) : best;
}

type Found<T> = { value: T; index: number };

/** Retire du texte les morceaux reconnus (pour ne pas les relire comme durée ou quantité). */
function take(s: string, re: RegExp): { match: RegExpExecArray | null; rest: string } {
  const match = re.exec(s);
  if (!match) return { match: null, rest: s };
  return { match, rest: s.slice(0, match.index) + " ".repeat(match[0].length) + s.slice(match.index + match[0].length) };
}

const CLOCK = String.raw`(\d{1,2}) h(?: (\d{1,2})(?! min))?`;

function readDurations(s: string): Found<number>[] {
  const out: Found<number>[] = [];
  const re = /(?<= )(\d+) h(?: (\d{1,2}))?(?: min)?(?= )|(?<= )(\d+) min(?= )/g;
  for (const m of s.matchAll(re)) {
    const minutes = m[3] !== undefined ? Number(m[3]) : Number(m[1]) * 60 + Number(m[2] ?? 0);
    if (minutes > 0) out.push({ value: minutes, index: m.index });
  }
  return out;
}

// ----------------------------------------------------------------------------
// Type d'activité : le premier mot-clé de la phrase l'emporte
// ----------------------------------------------------------------------------

const TYPE_PATTERNS: [EventType, RegExp][] = [
  ["pumping", / (?:tire lait|tire du lait|tirage|tire \d+ ml|expression)\b/],
  ["sleep", / (?:dort|dormi|dormir|dodo|sieste|sommeil|endormie?|s est couchee?|reveillee?|nuit)\b/],
  ["breastfeeding", / (?:tetee|tete|allaitement|allaite|seins?)\b/],
  ["bottle", / (?:biberons?|bib|a bu|lait)\b/],
  ["diaper", / (?:couches?|change|changee?|pipi|caca|selles?|mouillee)\b/],
  ["temperature", / (?:temperature|fievre|degres|thermometre)\b/],
  [
    "medication",
    / (?:medicaments?|doliprane|paracetamol|efferalgan|dafalgan|ibuprofene|advil|nurofen|vitamine|zymad|uvedose|sirop|antibiotiques?|amoxicilline|gaviscon|smecta)\b/,
  ],
  ["solid_food", / (?:mange|puree|compote|diversification|soupe|yaourt|cereales|petit pot|repas solide)\b/],
  ["bath", / bain\b/],
  ["note", /^ note\b/],
];

const MEDICATION_NAMES: Record<string, string> = {
  doliprane: "Doliprane",
  paracetamol: "Paracétamol",
  efferalgan: "Efferalgan",
  dafalgan: "Dafalgan",
  ibuprofene: "Ibuprofène",
  advil: "Advil",
  nurofen: "Nurofen",
  vitamine: "Vitamine D",
  zymad: "Zymad",
  uvedose: "Uvédose",
  amoxicilline: "Amoxicilline",
  gaviscon: "Gaviscon",
  smecta: "Smecta",
  sirop: "Sirop",
};

const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const frNumber = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

/** Texte libre pris dans la phrase d'origine (accents conservés). */
function freeText(original: string, after: RegExp, max: number): string {
  const m = after.exec(original);
  if (!m) return "";
  return capitalize(
    original
      .slice(m.index + m[0].length)
      .replace(/\s+(?:à|a|vers|il y a|hier|ce matin|ce soir|cet après-midi)\s+.*$/i, "")
      .replace(/^[\s:,]+|[\s.,!?]+$/g, "")
      .slice(0, max),
  );
}

// ----------------------------------------------------------------------------
// Interprétation
// ----------------------------------------------------------------------------

/** Une seule activité (la première nommée dans la phrase). */
export function parseVoice(input: string, now: Date): VoiceResult {
  return interpret(input, now);
}

/**
 * defaultAt : heure à utiliser si la phrase n'en donne pas (heure dite pour une
 * autre activité de la même phrase). out.explicitAt reçoit l'heure dite, s'il y en a une.
 */
function interpret(input: string, now: Date, defaultAt?: Date, out?: { explicitAt: Date | null }): VoiceResult {
  const original = input.trim();
  const base = defaultAt ?? now;
  if (!original) return { ok: false, message: "Je n'ai rien entendu. Réessayez ou tapez la phrase." };
  let s = normalizeSpeech(original);

  // Type d'activité
  let type: EventType | null = null;
  let typeIndex = Infinity;
  for (const [t, re] of TYPE_PATTERNS) {
    const m = re.exec(s);
    if (m && m.index < typeIndex) {
      type = t;
      typeIndex = m.index;
    }
  }
  if (!type) {
    return { ok: false, message: "Je n'ai pas reconnu l'activité. Dites par exemple « biberon de 120 ml » ou « couche pipi »." };
  }

  // Jour et moment de la journée
  const ctx: Ctx = { now, dayOffset: null, meridiem: null };
  if (/ avant hier /.test(s)) ctx.dayOffset = -2;
  else if (/ hier /.test(s)) ctx.dayOffset = -1;
  if (/ pm /.test(s)) ctx.meridiem = "pm";
  else if (/ am /.test(s)) ctx.meridiem = "am";

  // Plage horaire « de 13 h à 14 h 30 », « entre 22 h et 6 h »
  let rangeStart: Date | null = null;
  let rangeEnd: Date | null = null;
  {
    const { match, rest } = take(s, new RegExp(String.raw` (?:de|entre|depuis) ${CLOCK} (?:a|et|jusqu a) (\d{1,2})(?: h(?: (\d{1,2}))?)? `));
    if (match) {
      const end = resolveClock(Number(match[3]), Number(match[4] ?? 0), ctx);
      if (end) {
        // Début : le plus tard possible avant la fin (« de 22 h à 6 h » : la veille)
        const endDay = parisDayKey(end);
        const sh = Number(match[1]);
        const sm = Number(match[2] ?? 0);
        const start =
          sh > 23 || sm > 59
            ? null
            : latest([endDay, addDays(endDay, -1)].flatMap((day) => hoursFor(sh, ctx, true).map((h) => atClock(day, h, sm))).filter((d) => d !== null && d < end));
        if (start) {
          rangeStart = start;
          rangeEnd = end;
          s = rest;
        }
      }
    }
  }

  // « il y a 20 min », « il y a 1 h 30 »
  let relative: Date | null = null;
  {
    const { match, rest } = take(s, / il y a (?:(\d+) h(?: (\d{1,2}))?(?: min)?|(\d+) min) /);
    if (match) {
      const minutes = match[3] !== undefined ? Number(match[3]) : Number(match[1]) * 60 + Number(match[2] ?? 0);
      relative = new Date(now.getTime() - minutes * MINUTE);
      s = rest;
    }
  }

  // Heure : « à 14 h 30 », « vers 9 h » ; sans préposition, sauf après un mot de durée
  let clock: Date | null = null;
  {
    let { match, rest } = take(s, new RegExp(String.raw` (?:a|vers|depuis|des|pour) ${CLOCK}(?= )`));
    if (!match) {
      const bare = new RegExp(String.raw`(?<! (?:pendant|durant|de|d|dormi|fait|dure|duree|il y a))(?<! \d) ${CLOCK}(?= )`);
      ({ match, rest } = take(s, bare));
    }
    if (match) {
      clock = resolveClock(Number(match[1]), Number(match[2] ?? 0), ctx);
      if (clock) s = rest;
    }
  }

  const durations = readDurations(s);
  const totalDuration = durations.reduce((a, d) => a + d.value, 0);
  if (out) out.explicitAt = rangeStart ?? clock ?? relative;
  const at = rangeStart ?? clock ?? relative ?? base;
  let started = at;
  let ended: Date | null = null;
  const data: Record<string, string | number> = {};
  const details: string[] = [];

  const volumeMatch = / (\d+(?:,\d+)?) (ml|cl) /.exec(s);
  const volume = volumeMatch ? Math.round(Number(volumeMatch[1].replace(",", ".")) * (volumeMatch[2] === "cl" ? 10 : 1)) : null;
  const side = (text: string) => (/ gauche /.test(text) ? "left" : / droite? /.test(text) ? "right" : null);

  switch (type) {
    case "bottle": {
      const bare = / (\d{2,3}) /.exec(s);
      const ml = volume ?? (bare && Number(bare[1]) >= 10 && Number(bare[1]) <= 400 ? Number(bare[1]) : null);
      if (ml !== null) {
        data.volume_ml = ml;
        details.push(`${ml} ml`);
      }
      data.milk_type = / maternel/.test(s) ? "breast_milk" : "formula";
      if (data.milk_type === "breast_milk") details.push("lait maternel");
      break;
    }
    case "breastfeeding": {
      // « 10 min à gauche et 5 à droite », « sein droit 8 min », « tétée de 15 min »
      const sideMinutes = (word: string) => {
        const m = new RegExp(` (\\d+) (?:min )?(?:a |au |du )?(?:sein )?${word}(?= )| ${word} (?:pendant |de )?(\\d+)(?= )`).exec(s);
        return m ? Number(m[1] ?? m[2]) : null;
      };
      const sl = sideMinutes("gauche");
      const sr = sideMinutes("droite?");
      let l = sl ?? 0;
      let r = sr ?? 0;
      if (sl === null && sr === null) {
        l = totalDuration;
        if (/ (?:chaque|chacun|les 2|des 2|2 seins)/.test(s)) r = l;
      }
      if (l || r) {
        data.left_min = l;
        data.right_min = r;
        // Côté non dit : la durée est notée à gauche (comme le chronomètre), sans l'annoncer.
        if (sl === null && sr === null && !r) details.push(`${l} min`);
        else {
          if (l) details.push(`gauche ${l} min`);
          if (r) details.push(`droit ${r} min`);
        }
      }
      break;
    }
    case "pumping": {
      if (volume !== null) {
        data.volume_ml = volume;
        details.push(`${volume} ml`);
      }
      if (totalDuration) {
        data.duration_min = totalDuration;
        details.push(formatDuration(totalDuration));
      }
      data.side = side(s) ?? "both";
      break;
    }
    case "sleep": {
      if (rangeStart && rangeEnd) {
        started = rangeStart;
        ended = rangeEnd;
      } else if (totalDuration) {
        if (/ reveill/.test(s) || !(clock ?? relative)) {
          ended = clock ?? relative ?? base;
          started = new Date(ended.getTime() - totalDuration * MINUTE);
        } else {
          started = clock ?? relative ?? base;
          ended = new Date(Math.min(started.getTime() + totalDuration * MINUTE, now.getTime()));
        }
      } else if (clock ?? relative) {
        started = (clock ?? relative) as Date;
        ended = now; // « endormi à 14 h » : jusqu'à maintenant, à ajuster
      }
      if (ended && ended <= started) ended = null;
      // Plus de 14 h « jusqu'à maintenant » : l'heure de réveil n'est pas connue (« dodo à 20 h » le lendemain).
      if (ended === now && now.getTime() - started.getTime() > 14 * 60 * MINUTE) ended = null;
      // Nuit : dite, ou endormi entre 19 h et 5 h sans parler de sieste
      const startHour = Number(toParisInputValue(started).slice(11, 13));
      data.kind = / nuit /.test(s) || (!/ sieste /.test(s) && (startHour >= 19 || startHour < 5)) ? "night" : "nap";
      details.push(data.kind === "night" ? "nuit" : "sieste");
      break;
    }
    case "diaper": {
      const wet = / (?:pipi|mouillee|urine)/.test(s);
      const dirty = / (?:caca|selles?|souillee|sales?)\b/.test(s);
      const kind = / (?:mixte|les 2)/.test(s) || (wet && dirty) ? "mixed" : dirty ? "dirty" : wet ? "wet" : null;
      if (kind) {
        data.kind = kind;
        details.push({ wet: "mouillée", dirty: "selles", mixed: "mixte" }[kind]);
      }
      break;
    }
    case "temperature": {
      const m = / (3[4-9]|4[0-3])(?:,(\d)| (\d)(?= ))?(?= )/.exec(s);
      if (m) {
        const celsius = Number(`${m[1]}.${m[2] ?? m[3] ?? 0}`);
        data.celsius = celsius;
        details.push(`${frNumber(celsius)} °C`);
      }
      break;
    }
    case "medication": {
      const key = Object.keys(MEDICATION_NAMES).find((k) => new RegExp(` ${k}`).test(s));
      if (key) data.name = MEDICATION_NAMES[key];
      const dose = / (\d+(?:,\d+)?) (ml|mg|gouttes?|doses?|sachets?|comprimes?|pipettes?) /.exec(s);
      if (dose) data.dose = `${dose[1]} ${dose[2].replace("comprimes", "comprimés").replace("comprime", "comprimé")}`;
      if (data.name) details.push(String(data.name));
      if (data.dose) details.push(String(data.dose));
      break;
    }
    case "solid_food": {
      const food =
        freeText(original, /\b(?:a\s+)?mang[ée]\s+(?:de\s+la\s+|de\s+l'|du\s+|des\s+|un\s+|une\s+)?/i, 80) ||
        (/(pur[ée]e|compote|soupe|yaourt|c[ée]r[ée]ales|petit[- ]pot)[^,.!?]*/i.exec(original)?.[0] ?? "");
      const clean = capitalize(food.replace(/\s+(?:à|a|vers|il y a|hier)\s+.*$/i, "").trim()).slice(0, 80);
      if (clean) {
        data.food = clean;
        details.push(clean);
      }
      break;
    }
    case "note": {
      const text = freeText(original, /^\s*note\s*[:,-]?\s*/i, 1000);
      if (text) data.text = text;
      break;
    }
    case "bath":
      break;
  }

  if (started > now) started = new Date(now);
  const today = parisDayKey(now);
  const day = parisDayKey(started);
  const dayLabel = day === today ? "" : day === addDays(today, -1) ? "hier " : `le ${day.slice(8)}/${day.slice(5, 7)} `;
  const when = ended ? `${dayLabel}de ${formatTime(started)} à ${formatTime(ended)}` : `${dayLabel}à ${formatTime(started)}`;

  return {
    ok: true,
    draft: {
      type,
      started_at: toParisInputValue(started),
      ...(ended ? { ended_at: toParisInputValue(ended) } : {}),
      data,
      summary: [EVENT_META[type].label, ...details, when].join(" · "),
    },
  };
}

// ----------------------------------------------------------------------------
// Plusieurs activités dans une phrase
// « À 7 h biberon de 150 ml et couche mixte », « tétée 10 minutes puis sieste de 13 h à 14 h »
// ----------------------------------------------------------------------------

/** Même longueur que l'original (positions conservées) : minuscules, sans accents, apostrophes et traits d'union → espaces. */
export function flatten(input: string): string {
  let out = "";
  for (const ch of input) {
    const f = ch.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const c = f.length === 1 ? f : " ";
    out += ch.length === 2 ? "  " : /['’`-]/.test(c) ? " " : c;
  }
  return out;
}

/** Liaisons entre deux activités (pas le « et » d'une plage « entre 22 h et 6 h »). */
export const CONNECTOR = /\s*(?:[,;.]|\b(?:et aussi|et puis|puis|ensuite|alors|et(?! \d+ ?h\b)))\s+/g;

/** Découpe la phrase d'origine en morceaux, un par activité. */
/** Mot-clé de découpage ; named : nom précis (« Doliprane », « ROR »), qui fait une entrée à lui seul. */
export type Keyword<T extends string> = { type: T; re: RegExp; named?: boolean };

/**
 * Découpe une phrase en morceaux, un par chose nommée. Les mots-clés qui se chevauchent
 * (« tire lait » / « lait ») : le premier, le plus long, l'emporte ; les mots-clés successifs
 * du même type (« couche pipi et caca », « vaccin hexavalent ») ne font qu'une entrée, sauf
 * deux noms précis (« amoxicilline et doliprane »). La coupure se fait sur la dernière liaison
 * (et, puis, virgule…) entre deux entrées, sinon juste avant le mot-clé suivant.
 */
export function splitOnKeywords<T extends string>(
  input: string,
  keywords: Keyword<T>[],
  skip?: (type: T, word: string, before: string, after: string) => boolean,
): { text: string; type: T }[] {
  const original = input.trim();
  const flat = ` ${flatten(original)} `;
  const found: { type: T; start: number; end: number; named: boolean }[] = [];
  for (const { type, re, named = false } of keywords) {
    for (const m of flat.matchAll(new RegExp(re.source, "g"))) {
      const start = m.index;
      const end = start + m[0].length;
      if (skip?.(type, m[0].trim(), flat.slice(0, start), flat.slice(end))) continue;
      found.push({ type, start, end, named });
    }
  }
  found.sort((a, b) => a.start - b.start || b.end - a.end);
  const anchors: { type: T; start: number; end: number; hasNamed: boolean }[] = [];
  for (const m of found) {
    const last = anchors.at(-1);
    if (last && m.start < last.end) continue;
    if (last && last.type === m.type && !(m.named && last.hasNamed)) {
      last.end = m.end;
      last.hasNamed ||= m.named;
    } else anchors.push({ type: m.type, start: m.start, end: m.end, hasNamed: m.named });
  }
  if (anchors.length <= 1) return original ? [{ text: original, type: anchors[0]?.type as T }] : [];

  const parts: { text: string; type: T }[] = [];
  let from = 0;
  for (let i = 1; i < anchors.length; i++) {
    const between = flat.slice(anchors[i - 1].end, anchors[i].start + 1); // + l'espace qui précède le mot-clé
    const link = [...between.matchAll(CONNECTOR)].at(-1);
    const cut = link ? anchors[i - 1].end + link.index : anchors[i].start;
    parts.push({ text: original.slice(Math.max(0, from - 1), Math.max(0, cut - 1)), type: anchors[i - 1].type });
    from = link ? cut + link[0].length : anchors[i].start;
  }
  parts.push({ text: original.slice(Math.max(0, from - 1)), type: anchors.at(-1)!.type });
  return parts.map((p) => ({ ...p, text: p.text.replace(/^[\s,;.]+|[\s,;.]+$/g, "") })).filter((p) => p.text);
}

/** Découpe la phrase d'origine en morceaux, un par activité. */
export function splitActivities(input: string): string[] {
  const parts = splitOnKeywords(
    input,
    TYPE_PATTERNS.map(([type, re]) => ({ type, re })),
    // « cette nuit », « la nuit dernière » : un moment, pas un sommeil
    (type, word, before, after) => type === "sleep" && word === "nuit" && (/(?:cette|la)\s*$/.test(before) || /^\s+derniere/.test(after)),
  ).map((p) => p.text);
  return parts.length ? parts : [input.trim()];
}

/**
 * Toutes les activités de la phrase. Une heure dite une seule fois vaut pour les
 * activités qui n'en donnent pas (la plus proche, celle d'avant en priorité).
 */
export function parseVoiceAll(input: string, now: Date): VoiceMultiResult {
  const parts = splitActivities(input);
  if (parts.length <= 1) {
    const single = parseVoice(input, now);
    return single.ok ? { ok: true, drafts: [single.draft] } : single;
  }
  const firstPass = parts.map((part) => {
    const out = { explicitAt: null as Date | null };
    return { part, result: interpret(part, now, undefined, out), explicitAt: out.explicitAt };
  });
  const drafts: VoiceDraft[] = [];
  firstPass.forEach(({ part, result, explicitAt }, i) => {
    if (!result.ok) return;
    if (explicitAt) return drafts.push(result.draft);
    const before = firstPass.slice(0, i).reverse().find((p) => p.explicitAt)?.explicitAt;
    const after = firstPass.slice(i + 1).find((p) => p.explicitAt)?.explicitAt;
    const inherited = before ?? after;
    const again = inherited ? interpret(part, now, inherited) : result;
    if (again.ok) drafts.push(again.draft);
  });
  if (!drafts.length) return { ok: false, message: "Je n'ai pas reconnu l'activité. Dites par exemple « biberon de 120 ml » ou « couche pipi »." };
  return { ok: true, drafts };
}

/** Morceau de la phrase d'origine qui suit le mot-clé, jusqu'à un mot d'arrêt. */
export function textAfter(original: string, keyword: RegExp, stop: RegExp, max: number): string {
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
