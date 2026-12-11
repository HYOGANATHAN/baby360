/** Dossier de santé et documents — fonctions pures, testées. */

export const MEDICAL_KINDS = {
  vaccination: { label: "Vaccins", one: "Vaccin", statuses: ["done", "planned"] },
  medication: { label: "Traitements", one: "Traitement", statuses: ["active", "stopped"] },
  allergy: { label: "Allergies", one: "Allergie", statuses: ["active"] },
  note: { label: "Notes", one: "Note", statuses: [] },
} as const satisfies Record<string, { label: string; one: string; statuses: readonly string[] }>;
export type MedicalKind = keyof typeof MEDICAL_KINDS;
export const isMedicalKind = (v: unknown): v is MedicalKind => typeof v === "string" && v in MEDICAL_KINDS;

export const MEDICAL_STATUS: Record<string, string> = {
  done: "Fait",
  planned: "Prévu",
  active: "En cours",
  stopped: "Arrêté",
};

export const DOC_TYPES = {
  prescription: "Ordonnance",
  insurance_card: "Carte de mutuelle",
  medical_report: "Compte rendu",
  lab_result: "Analyse sanguine",
  imaging: "Radio / échographie",
  certificate: "Certificat",
  other: "Autre",
} as const;
export type DocType = keyof typeof DOC_TYPES;
export const isDocType = (v: unknown): v is DocType => typeof v === "string" && Object.hasOwn(DOC_TYPES, v);

/** Onglets de documents : ordonnances et carte de mutuelle à part, le reste dans « Documents ». */
export const DOC_SECTIONS = {
  ordonnances: {
    href: "/sante/ordonnances",
    tab: "Ordonnances",
    types: ["prescription"],
    intro: "Ordonnances du pédiatre ou du médecin, en photo ou en PDF.",
    add: "Ajouter une ordonnance",
    empty: "Aucune ordonnance pour l'instant.",
    titlePlaceholder: "Ordonnance du pédiatre",
    expiryLabel: "Valable jusqu'au",
  },
  analyses: {
    href: "/sante/analyses",
    tab: "Analyses sanguines",
    types: ["lab_result"],
    intro: "Résultats de prises de sang et autres analyses de laboratoire.",
    add: "Ajouter une analyse",
    empty: "Aucune analyse pour l'instant.",
    titlePlaceholder: "Bilan sanguin",
    expiryLabel: "À refaire avant le",
  },
  imagerie: {
    href: "/sante/imagerie",
    tab: "Radio / écho",
    types: ["imaging"],
    intro: "Radiographies, échographies et leurs comptes rendus.",
    add: "Ajouter une radio ou une écho",
    empty: "Aucune radio ni échographie pour l'instant.",
    titlePlaceholder: "Échographie des hanches",
    expiryLabel: "À refaire avant le",
  },
  mutuelle: {
    href: "/sante/mutuelle",
    tab: "Carte mutuelle",
    types: ["insurance_card"],
    intro: "Carte de mutuelle (recto, verso) : toujours sous la main chez le médecin ou à la pharmacie.",
    add: "Ajouter une carte de mutuelle",
    empty: "Aucune carte de mutuelle enregistrée.",
    titlePlaceholder: "Carte de mutuelle 2027",
    expiryLabel: "Fin de validité",
  },
  documents: {
    href: "/sante/documents",
    tab: "Documents",
    types: ["medical_report", "certificate", "other"],
    intro: "Comptes rendus, certificats et autres documents.",
    add: "Ajouter un document",
    empty: "Aucun document pour l'instant.",
    titlePlaceholder: "Compte rendu de consultation",
    expiryLabel: "Expire le",
  },
} as const satisfies Record<
  string,
  {
    href: string;
    tab: string;
    types: readonly DocType[];
    intro: string;
    add: string;
    empty: string;
    titlePlaceholder: string;
    expiryLabel: string;
  }
>;
export type DocSection = keyof typeof DOC_SECTIONS;

/** Onglet où se range un type de document. */
export function docSectionOf(type: string): DocSection {
  for (const key of Object.keys(DOC_SECTIONS) as DocSection[]) {
    if ((DOC_SECTIONS[key].types as readonly string[]).includes(type)) return key;
  }
  return "documents";
}

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export type AllowedMime = "application/pdf" | "image/jpeg" | "image/png" | "image/webp";
export const MIME_EXTENSION: Record<AllowedMime, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/**
 * Type réel du fichier, d'après ses premiers octets (pas d'après le nom ni
 * le type annoncé par le navigateur). null si le format n'est pas accepté.
 */
export function detectMime(bytes: Uint8Array): AllowedMime | null {
  const at = (i: number, ...vals: number[]) => vals.every((v, k) => bytes[i + k] === v);
  if (bytes.length >= 5 && at(0, 0x25, 0x50, 0x44, 0x46, 0x2d)) return "application/pdf"; // %PDF-
  if (bytes.length >= 3 && at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (bytes.length >= 8 && at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (bytes.length >= 12 && at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  return null;
}

/** « 850 o », « 12 Ko », « 2,4 Mo » */
export function formatBytes(n: number): string {
  if (n < 1024) return `${n} o`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} Ko`;
  return `${(n / (1024 * 1024)).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;
}

/** Échéance d'un document (carte de mutuelle, ordonnance…). */
export function expiryInfo(expiresOn: string | null, todayKey: string): { label: string; tone: "ok" | "warn" | "low" } | null {
  if (!expiresOn) return null;
  const days = Math.round((Date.parse(`${expiresOn}T00:00:00Z`) - Date.parse(`${todayKey}T00:00:00Z`)) / 86_400_000);
  if (days < 0) return { label: "Expiré", tone: "low" };
  if (days === 0) return { label: "Expire aujourd'hui", tone: "low" };
  if (days <= 30) return { label: days === 1 ? "Expire demain" : `Expire dans ${days} jours`, tone: "warn" };
  return null;
}
