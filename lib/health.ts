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
  lab_result: "Résultat d'analyse",
  certificate: "Certificat",
  other: "Autre",
} as const;
export type DocType = keyof typeof DOC_TYPES;
export const isDocType = (v: unknown): v is DocType => typeof v === "string" && v in DOC_TYPES;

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
