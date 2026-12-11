"use server";

import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

/** Accepte une invitation (jeton lu dans le fragment de l'adresse, côté navigateur). */
export async function acceptInvitation(token: string): Promise<{ ok: false; message: string } | never> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Connectez-vous d'abord." };
  if (!/^[0-9a-f]{64}$/.test(token)) return { ok: false, message: "Ce lien d'invitation est incomplet ou invalide." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_household_invitation", { p_token: token });
  if (error) {
    const m = error.message;
    const message = m.includes("autre adresse")
      ? `Cette invitation a été créée pour une autre adresse e-mail que la vôtre (${user.email}). Connectez-vous avec l'adresse invitée.`
      : m.includes("contient des données")
        ? "Votre compte a déjà son propre foyer avec des données (bébé, suivi). Pour rejoindre ce foyer, utilisez un compte sans données."
        : m.includes("déjà partie")
          ? "Vous faites déjà partie de ce foyer."
          : m.includes("complet")
            ? "Ce foyer est complet (8 membres au maximum)."
            : "Cette invitation n'est plus valable (expirée, annulée ou déjà utilisée). Demandez-en une nouvelle.";
    return { ok: false, message };
  }
  redirect("/famille?bienvenue=1");
}
