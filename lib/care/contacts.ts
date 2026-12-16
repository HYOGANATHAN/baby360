/** Mes soignants : contacts saisis à la main par le foyer (pédiatre, médecin, pharmacie…). */

export const CONTACT_KINDS = {
  pediatrician: "Pédiatre",
  doctor: "Médecin",
  pharmacy: "Pharmacie",
  pmi: "PMI",
  other: "Autre",
} as const;
export type ContactKind = keyof typeof CONTACT_KINDS;

export type CareContact = {
  id: string;
  kind: ContactKind;
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
};

export const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Cherche une adresse e-mail dans un texte lu (QR code « mailto: », carte de visite, signature). */
export function findEmail(text: string): string | null {
  const decoded = (() => {
    try {
      return decodeURIComponent(text);
    } catch {
      return text;
    }
  })();
  const match = decoded.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  return match ? match[0].toLowerCase() : null;
}

/** Lien tel: utilisable (chiffres et + seulement). */
export const telHref = (phone: string) => `tel:${phone.replace(/[^0-9+]/g, "")}`;
