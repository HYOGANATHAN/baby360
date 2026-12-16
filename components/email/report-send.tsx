import { getAccess, getAppContext } from "@/lib/auth/dal";
import { getCareContacts, getEmailContacts } from "@/lib/care/queries";
import type { Area } from "@/lib/household/roles";
import { SendByEmailButton } from "./send-by-email";

/** Lance tôt la lecture des soignants (même requête, mise en cache), en parallèle des données de la page. */
export function preloadReportContacts(areas: Set<Area>) {
  if (areas.has("sante") && areas.has("suivi")) void getCareContacts();
}

/** « Envoyer par e-mail » du rapport : il faut aussi le droit santé (le fichier passe par l'espace privé des documents). */
export async function ReportSendButton({ babyId, babyName }: { babyId: string; babyName: string }) {
  const [{ areas }, { user }] = await Promise.all([getAccess(), getAppContext()]);
  if (!areas.has("sante") || !areas.has("suivi") || user.isAnonymous) return null;
  const contacts = await getEmailContacts();
  return <SendByEmailButton target={{ type: "report", babyId, babyName }} contacts={contacts} suggested="pediatrician" label="Envoyer le rapport" />;
}
