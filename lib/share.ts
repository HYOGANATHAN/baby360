/** Envoi par e-mail depuis la messagerie de l'utilisateur (le site n'envoie rien lui-même). */
import { formatDate, parisDayKey } from "@/lib/time";

/** Durée de validité d'un lien envoyé (rapport, carte mutuelle, ordonnance). */
export const SHARE_LINK_DAYS = 7;

export type MailDraft = { to: string; subject: string; body: string };

/** Lien mailto: (destinataire, objet et texte encodés). */
export function mailtoHref({ to, subject, body }: MailDraft): string {
  return `mailto:${encodeURIComponent(to).replace(/%40/g, "@")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function shareBody(intro: string, url: string, expiresAt: string): string {
  return [
    "Bonjour,",
    "",
    intro,
    url,
    "",
    `Le lien est valable jusqu'au ${formatDate(parisDayKey(new Date(expiresAt)))}.`,
    "",
    "Bien cordialement,",
  ].join("\n");
}
