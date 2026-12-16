import { redirect } from "next/navigation";

/** Ancien onglet du comparateur : tout est maintenant sur /comparateur. */
export default function Page() {
  redirect("/comparateur");
}
