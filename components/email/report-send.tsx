import { getAccess, getAppContext } from "@/lib/auth/dal";
import { getEmailContacts } from "@/lib/care/queries";
import { SendByEmailButton } from "./send-by-email";

/** « Envoyer par e-mail » du rapport : il faut aussi le droit santé (le fichier passe par l'espace privé des documents). */
export async function ReportSendButton({ babyId, babyName }: { babyId: string; babyName: string }) {
  const [{ areas }, { user }] = await Promise.all([getAccess(), getAppContext()]);
  if (!areas.has("sante") || !areas.has("suivi") || user.isAnonymous) return null;
  const contacts = await getEmailContacts();
  return <SendByEmailButton target={{ type: "report", babyId, babyName }} contacts={contacts} suggested="pediatrician" label="Envoyer le rapport" />;
}
