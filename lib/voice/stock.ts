import {
  type StockCategory,
  formatQuantity,
  shoppingLabel,
  unitFor,
} from "@/lib/stock";
import { addDays, formatDate, parisDayKey } from "@/lib/time";
import { readDay } from "./health";
import { flatten, normalizeSpeech } from "./parse";

/**
 * Saisie vocale des stocks : achat (« j'ai acheté 2 paquets de 50 couches taille 3
 * pour 32 euros chez Carrefour »), recomptage (« il reste 40 couches ») et liste de
 * courses (« ajoute des lingettes et du coton à la liste »). Interprète intégré,
 * sans service externe ; chaque ligne est vérifiée avant d'être enregistrée.
 */

export type VoiceStock = {
  inventory_id: string;
  name: string;
  category: string;
  unit: string;
  size_label: string | null;
};

export type StockDraft =
  | {
      action: "purchase";
      inventoryId: string | null;
      quantity: number | null;
      spent_on: string;
      amount_eur?: number;
      retailer_name?: string;
      saving_eur?: number;
      summary: string;
    }
  | {
      action: "recount";
      inventoryId: string | null;
      counted: number | null;
      summary: string;
    }
  | { action: "shopping"; label: string; quantity?: string; summary: string };

export type StockVoiceResult =
  { ok: true; drafts: StockDraft[] } | { ok: false; message: string };

export const STOCK_VOICE_EXAMPLES = [
  "J'ai acheté 2 paquets de 50 couches taille 3 pour 32 euros chez Carrefour",
  "Il reste 40 couches",
  "Il reste 1 boîte de lait",
  "Ajoute des lingettes et du coton à la liste de courses",
] as const;

// ----------------------------------------------------------------------------
// Intention
// ----------------------------------------------------------------------------

type Action = StockDraft["action"];

const INTENTS: [Action, RegExp][] = [
  [
    "shopping",
    / (?:liste|courses|a acheter|a racheter|faut (?:r)?acheter|faudra (?:r)?acheter|penser a (?:r)?acheter|besoin de|besoin d)\b/,
  ],
  [
    "recount",
    / (?:il (?:en )?reste|il n en reste|reste|restent|plus que|encore|j ai compte|compte|recompte|recompter|au total)\b/,
  ],
  [
    "purchase",
    / (?:achete|achetee|achetes|achat|rachete|pris|commande|recu|livre|livres)\b/,
  ],
];

function intentOf(s: string): Action | null {
  let best: { action: Action; index: number } | null = null;
  for (const [action, re] of INTENTS) {
    const m = re.exec(s);
    if (m && (!best || m.index < best.index)) best = { action, index: m.index };
  }
  return best?.action ?? null;
}

// ----------------------------------------------------------------------------
// Quel stock ?
// ----------------------------------------------------------------------------

const CATEGORY_WORDS: Record<StockCategory, RegExp> = {
  diapers: / couches?\b/,
  wipes: / lingettes?\b/,
  formula:
    / (?:lait|laits|guigoz|gallia|nidal|modilac|bledilait|physiolac|novalac)\b/,
  hygiene:
    / (?:savon|gel lavant|shampo+ing|coton|serum|dosettes?|creme|liniment|gants?|mouche bebe)\b/,
};

const STOP = new Set([
  "taille",
  "bebe",
  "pour",
  "avec",
  "sans",
  "des",
  "les",
  "une",
  "paquet",
  "paquets",
  "boite",
  "boites",
  "pack",
]);

function nameTokens(stock: VoiceStock): string[] {
  const categoryWord = CATEGORY_WORDS[stock.category as StockCategory];
  return flatten(stock.name)
    .split(/[^a-z0-9]+/)
    .filter(
      (t) =>
        t.length >= 3 &&
        !STOP.has(t) &&
        !/^\d+$/.test(t) &&
        !(categoryWord && categoryWord.test(` ${t} `)),
    );
}

const SIZE = / (?:taille |t ?)([0-7]) /;
const sizeOf = (s: string) => SIZE.exec(s)?.[1] ?? null;

/** Le stock le plus probable ; null si aucun ou si plusieurs se valent. */
export function matchStock(segment: string, stocks: VoiceStock[]): VoiceStock | null {
  const flat = ` ${flatten(segment)} `;
  // Une catégorie nommée (« lingettes », « lait ») : seuls ses stocks conviennent
  const named = (Object.keys(CATEGORY_WORDS) as StockCategory[]).filter((c) => CATEGORY_WORDS[c].test(flat));
  const candidates = named.length ? stocks.filter((s) => named.includes(s.category as StockCategory)) : stocks;
  if (!candidates.length) return null;
  const size = sizeOf(` ${normalizeSpeech(segment)} `);
  const scored = candidates.map((stock) => {
    let score = named.includes(stock.category as StockCategory) ? 2 : 0;
    if (size) score += stock.size_label === `T${size}` ? 3 : stock.size_label ? -2 : 0;
    for (const token of nameTokens(stock)) if (new RegExp(` ${token}s?\\b`).test(flat)) score += 2;
    return { stock, score };
  });
  const best = Math.max(...scored.map((x) => x.score));
  const top = scored.filter((x) => x.score === best);
  if (best <= 0) return candidates.length === 1 && !size ? candidates[0] : null;
  return top.length === 1 ? top[0].stock : null;
}

// ----------------------------------------------------------------------------
// Montants, quantités, enseigne
// ----------------------------------------------------------------------------

const RETAILERS: [RegExp, string][] = [
  [/ carrefour\b/, "Carrefour"],
  [/ (?:leclerc|e leclerc)\b/, "E.Leclerc"],
  [/ auchan\b/, "Auchan"],
  [/ lidl\b/, "Lidl"],
  [/ aldi\b/, "Aldi"],
  [/ intermarche\b/, "Intermarché"],
  [/ monoprix\b/, "Monoprix"],
  [/ (?:super u|systeme u|hyper u|magasins? u)\b/, "Magasins U"],
  [/ casino\b/, "Casino"],
  [/ franprix\b/, "Franprix"],
  [/ amazon\b/, "Amazon"],
  [/ cdiscount\b/, "Cdiscount"],
  [/ (?:aubert|vertbaudet|bebe 9|orchestra)\b/, "Magasin de puériculture"],
  [/ (?:pharmacie|parapharmacie)\b/, "Pharmacie"],
];

const euros = (whole: string, cents?: string) =>
  Math.round(
    (Number(whole.replace(",", ".")) + (cents ? Number(cents) / 100 : 0)) * 100,
  ) / 100;
const AMOUNT = / (\d+(?:,\d+)?) (?:euros?|eur|€)(?: (\d{1,2})(?= ))?/;

function readMoney(s: string): {
  amount?: number;
  saving?: number;
  rest: string;
} {
  let rest = s;
  let saving: number | undefined;
  const sv = new RegExp(
    String.raw` (?:economie|economise|promo|promotion|remise|reduction)s? (?:de |d )?` +
      AMOUNT.source.slice(1),
  ).exec(rest);
  if (sv) {
    saving = euros(sv[1], sv[2]);
    rest = rest.replace(sv[0], " ");
  }
  const am = AMOUNT.exec(rest);
  let amount: number | undefined;
  if (am) {
    amount = euros(am[1], am[2]);
    rest = rest.replace(am[0], " ");
  }
  return { amount, saving, rest };
}

const CONTAINER = String.raw`(?:paquets?|packs?|lots?|boites?|cartons?|sachets?|flacons?|tubes?|bouteilles?)`;

/** Quantité en unités du stock ; null si seule la quantité de paquets est connue. */
function readQuantity(
  s: string,
  stock: VoiceStock | null,
): { value: number | null; spoken: string | null } {
  let m = new RegExp(String.raw` (\d+) ${CONTAINER} de (\d+) `).exec(s);
  if (m) return { value: Number(m[1]) * Number(m[2]), spoken: null };
  m = new RegExp(String.raw` (?:1 )?${CONTAINER} de (\d+) `).exec(s);
  if (m) return { value: Number(m[1]), spoken: null };
  m = new RegExp(String.raw` (\d+(?:,\d+)?) (${CONTAINER}) `).exec(s);
  if (m) {
    const n = Number(m[1].replace(",", "."));
    const container = flatten(m[2]).replace(/s$/, "");
    const unit = flatten(stock?.unit ?? "").replace(/s$/, "");
    // « 2 boîtes » de lait compté en boîtes : c'est la quantité ; « 2 paquets » de couches : à préciser
    return unit && (unit === container || unit.startsWith(container))
      ? { value: n, spoken: null }
      : { value: null, spoken: `${m[1]} ${m[2]}` };
  }
  m = / (\d+(?:,\d+)?) /.exec(s);
  return m
    ? { value: Number(m[1].replace(",", ".")), spoken: null }
    : { value: null, spoken: null };
}

// ----------------------------------------------------------------------------
// Liste de courses
// ----------------------------------------------------------------------------

// Bornes de mot qui tiennent compte des lettres accentuées (\b ne connaît que l'ASCII)
const B = String.raw`(?<![\p{L}\p{N}])`;
const E = String.raw`(?![\p{L}\p{N}])`;
const SHOPPING_NOISE = [
  String.raw`${B}(?:ajoute[rz]?|rajoute[rz]?|mets|mettre|note[rz]?|inscri[st]|il (?:faut|faudra) (?:r?acheter|prendre)|penser à (?:r?acheter|prendre)|à r?acheter)${E}`,
  String.raw`${B}(?:on a |j['’]ai )?besoin d(?:e\s|['’])`,
  String.raw`${B}(?:à|a|sur|dans)\s+(?:la|ma|notre)\s+liste(?:\s+de\s+courses)?${E}`,
  String.raw`${B}liste\s+de\s+courses\s*:?`,
  String.raw`${B}liste\s*:`,
].map((src) => new RegExp(src, "giu"));
const ARTICLE =
  /^(?:(?:du|de la|des|de|un|une|le|la|les)\s+|(?:de l|d|l)['’]\s*)/i;
const WORD_NUMBER = "un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix";

function shoppingItems(original: string, stocks: VoiceStock[]): StockDraft[] {
  const cleaned = SHOPPING_NOISE.reduce(
    (text, re) => text.replace(re, " "),
    original,
  );
  return cleaned
    .split(/\s*(?:[,;]|\bet\b|\bpuis\b|\baussi\b)\s*/i)
    .map((part) =>
      part.replace(/^[\s.:'’-]+|[\s.!?:'’-]+$/g, "").replace(ARTICLE, ""),
    )
    .filter((part) => part.length > 1)
    .map((part) => {
      // « 2 paquets de couches », « 3 biberons » : la quantité à part
      const flat = flatten(part);
      const q =
        new RegExp(String.raw`^\d+\s+(?:${CONTAINER}\s+)?(?:de |d )?`).exec(
          flat,
        ) ??
        new RegExp(
          String.raw`^(?:${WORD_NUMBER})\s+${CONTAINER}\s+(?:de |d )?`,
        ).exec(flat);
      const quantity = q
        ? part
            .slice(0, q[0].length)
            .trim()
            .replace(/\s+(?:de|d['’])$/i, "")
        : undefined;
      const label = (q ? part.slice(q[0].length).trim() : part).replace(
        ARTICLE,
        "",
      );
      if (!label) return null;
      const sameKind = stocks.filter((s) =>
        CATEGORY_WORDS[s.category as StockCategory]?.test(
          ` ${flatten(label)} `,
        ),
      );
      const stock = sameKind.length ? matchStock(label, sameKind) : null;
      const text = (
        stock
          ? shoppingLabel(stock)
          : label.charAt(0).toUpperCase() + label.slice(1)
      ).slice(0, 120);
      return {
        action: "shopping" as const,
        label: text,
        ...(quantity ? { quantity: quantity.slice(0, 40) } : {}),
        summary: ["Liste de courses", text, quantity]
          .filter(Boolean)
          .join(" · "),
      };
    })
    .filter(
      (d): d is Extract<StockDraft, { action: "shopping" }> => d !== null,
    );
}

// ----------------------------------------------------------------------------
// Interprétation
// ----------------------------------------------------------------------------

const LINK = /\s*(?:[,;]|\.\s|\b(?:et aussi|et puis|puis|ensuite|et)\b)\s*/gi;

function namesProduct(part: string, stocks: VoiceStock[]): boolean {
  const flat = ` ${flatten(part)} `;
  return (
    Object.values(CATEGORY_WORDS).some((re) => re.test(flat)) ||
    stocks.some((stock) =>
      nameTokens(stock).some((t) => new RegExp(` ${t}s?\\b`).test(flat)),
    )
  );
}

/** Un morceau par produit : coupe sur « et », « puis », la virgule ; un morceau sans produit rejoint le précédent. */
export function splitProducts(input: string, stocks: VoiceStock[]): string[] {
  const parts: string[] = [];
  for (const piece of input.trim().split(LINK)) {
    if (!piece.trim()) continue;
    if (
      parts.length &&
      (!namesProduct(piece, stocks) || !namesProduct(parts.at(-1)!, stocks))
    )
      parts[parts.length - 1] += ` et ${piece}`;
    else parts.push(piece.trim());
  }
  return parts;
}

const dayLabel = (day: string, today: string) =>
  day === today
    ? "aujourd'hui"
    : day === addDays(today, -1)
      ? "hier"
      : formatDate(day);

export function parseStockVoice(
  input: string,
  now: Date,
  stocks: VoiceStock[],
): StockVoiceResult {
  const original = input.trim();
  if (!original)
    return {
      ok: false,
      message: "Je n'ai rien entendu. Réessayez ou tapez la phrase.",
    };
  const today = parisDayKey(now);
  const whole = normalizeSpeech(original);
  const sentenceIntent = intentOf(whole);
  if (!sentenceIntent) {
    return {
      ok: false,
      message:
        "Je n'ai pas compris. Dites « j'ai acheté… », « il reste… » ou « ajoute… à la liste de courses ».",
    };
  }
  const parts = splitProducts(original, stocks);
  const intents = parts.map((p) => intentOf(normalizeSpeech(p)));
  const sentenceDay = readDay(whole, today, false);
  // Chaque morceau garde son intention ; sinon celle du morceau le plus proche (d'abord avant)
  const drafts: StockDraft[] = parts.flatMap((part, i): StockDraft[] => {
    const action =
      intents[i] ??
      intents.slice(0, i).reverse().find(Boolean) ??
      intents.slice(i + 1).find(Boolean) ??
      sentenceIntent;
    if (action === "shopping") return shoppingItems(part, stocks);
    const s = normalizeSpeech(part);
    const stock = matchStock(part, stocks);
    const name = stock ? shoppingLabel(stock) : "stock à choisir";
    const money = readMoney(s);
    // La taille (« taille 3 ») n'est pas une quantité
    const rest = money.rest.replace(SIZE, " ");
    const { value, spoken } = readQuantity(
      rest.replace(/ (?:il y a|dans) \d+ \w+ /, " "),
      stock,
    );
    const unit = (n: number) => (stock ? unitFor(n, stock.unit) : "");
    if (action === "recount") {
      return [
        {
          action,
          inventoryId: stock?.inventory_id ?? null,
          counted: value,
          summary: [
            "Recomptage",
            name,
            value !== null
              ? `il en reste ${formatQuantity(value)} ${unit(value)}`.trim()
              : (spoken ?? "quantité à préciser"),
          ].join(" · "),
        },
      ];
    }
    const day = readDay(s, today, false) ?? sentenceDay ?? today;
    const spent_on = day > today ? today : day;
    const retailer = RETAILERS.find(
      ([re]) =>
        re.test(` ${flatten(part)} `) || re.test(` ${flatten(original)} `),
    )?.[1];
    return [
      {
        action: "purchase",
        inventoryId: stock?.inventory_id ?? null,
        quantity: value,
        spent_on,
        ...(money.amount !== undefined ? { amount_eur: money.amount } : {}),
        ...(money.saving !== undefined ? { saving_eur: money.saving } : {}),
        ...(retailer ? { retailer_name: retailer } : {}),
        summary: [
          "Achat",
          name,
          value !== null
            ? `+${formatQuantity(value)} ${unit(value)}`.trim()
            : spoken
              ? `${spoken} (nombre à préciser)`
              : "quantité à préciser",
          money.amount !== undefined
            ? `${money.amount.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`
            : null,
          retailer,
          dayLabel(spent_on, today),
        ]
          .filter(Boolean)
          .join(" · "),
      },
    ];
  });
  if (!drafts.length)
    return {
      ok: false,
      message:
        "Quel article ajouter à la liste ? Dites par exemple « ajoute des lingettes à la liste ».",
    };
  return { ok: true, drafts };
}
