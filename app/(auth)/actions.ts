"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { HOME_ROUTE, LOGIN_ROUTE, safeRedirectPath } from "@/lib/auth/routes";
import { getSiteUrl } from "@/lib/supabase/env";
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import {
  type FormState,
  newPasswordSchema,
  resetRequestSchema,
  signInSchema,
  signUpSchema,
  toFieldErrors,
  trialAccountSchema,
} from "@/lib/validation/auth";

async function siteUrl() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "http";
  return getSiteUrl(host ? `${proto}://${host}` : undefined);
}

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signInSchema.safeParse(Object.fromEntries(formData));
  const values = { email: String(formData.get("email") ?? "") };
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    const message =
      error.code === "email_not_confirmed"
        ? "Confirmez d'abord votre adresse e-mail grâce au lien reçu."
        : error.code === "user_banned"
          ? "Ce compte est bloqué. Contactez l'administrateur du service."
          : error.code === "invalid_credentials"
            ? "E-mail ou mot de passe incorrect."
            : "Connexion impossible pour le moment. Réessayez ; si cela continue, prévenez l'administrateur.";
    // Raison technique seulement (jamais l'adresse) : visible dans les journaux de l'hébergeur
    if (error.code !== "invalid_credentials") console.error("Connexion refusée par Supabase Auth :", error.code ?? error.status ?? "inconnue");
    return { status: "error", message, values };
  }
  redirect(safeRedirectPath(formData.get("next")));
}

/** Refus de Supabase Auth à l'inscription, en clair pour l'utilisateur. */
const SIGN_UP_ERRORS: Record<string, string> = {
  weak_password: "Mot de passe trop faible.",
  over_email_send_rate_limit: "Trop de demandes : réessayez dans quelques minutes.",
  signup_disabled: "Les inscriptions sont fermées : demandez votre compte à l'administrateur.",
  email_provider_disabled: "Les inscriptions sont fermées : demandez votre compte à l'administrateur.",
  user_already_exists: "Un compte existe déjà avec cette adresse : connectez-vous.",
  email_exists: "Un compte existe déjà avec cette adresse : connectez-vous.",
  email_address_invalid: "Cette adresse e-mail est refusée : vérifiez-la ou utilisez-en une autre.",
  email_address_not_authorized:
    "L'e-mail de confirmation n'a pas pu être envoyé à cette adresse. Prévenez l'administrateur (envoi d'e-mails à configurer).",
};

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signUpSchema.safeParse(Object.fromEntries(formData));
  const values = { email: String(formData.get("email") ?? ""), displayName: String(formData.get("displayName") ?? "") };
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { display_name: parsed.data.displayName },
      emailRedirectTo: `${await siteUrl()}/auth/confirm?next=${encodeURIComponent(safeRedirectPath(formData.get("next")))}`,
    },
  });
  if (error) {
    const message = SIGN_UP_ERRORS[error.code ?? ""];
    // Raison technique seulement (jamais l'adresse) : visible dans les journaux de l'hébergeur
    if (!message) console.error("Inscription refusée par Supabase Auth :", error.code ?? error.status ?? "inconnue");
    return { status: "error", message: message ?? "L'inscription n'a pas abouti. Réessayez.", values };
  }
  // Confirmation par e-mail activée : pas encore de session.
  if (!data.session) {
    return {
      status: "success",
      message: "Compte créé. Ouvrez le lien reçu par e-mail pour confirmer votre adresse, puis connectez-vous.",
    };
  }
  redirect(safeRedirectPath(formData.get("next")));
}

/**
 * Transforme l'essai en vrai compte : même identifiant, donc toutes les données
 * sont gardées. L'adresse est confirmée par e-mail si le projet l'exige ; le
 * mot de passe se choisit alors après le lien.
 */
export async function createAccountFromTrial(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getSessionUser();
  if (!user?.isAnonymous) return { status: "error", message: "Votre compte est déjà créé." };
  const parsed = trialAccountSchema.safeParse(Object.fromEntries(formData));
  const values = { email: String(formData.get("email") ?? ""), displayName: String(formData.get("displayName") ?? "") };
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };

  const supabase = await createClient();
  await supabase.from("profiles").update({ display_name: parsed.data.displayName }).eq("id", user.id);
  const { data, error } = await supabase.auth.updateUser(
    { email: parsed.data.email },
    { emailRedirectTo: `${await siteUrl()}/auth/confirm?next=${encodeURIComponent("/reinitialiser-mot-de-passe")}` },
  );
  if (error) {
    const message =
      error.code === "email_exists" || error.code === "user_already_exists"
        ? "Un compte existe déjà avec cette adresse : connectez-vous plutôt (les saisies de l'essai ne seront pas reprises)."
        : error.code === "over_email_send_rate_limit"
          ? "Trop de demandes : réessayez dans quelques minutes."
          : "Le compte n'a pas pu être créé. Réessayez.";
    return { status: "error", message, values };
  }
  revalidatePath("/", "layout");
  // Confirmation d'adresse exigée : l'e-mail est en attente, le mot de passe viendra après le lien.
  if (data.user?.email?.toLowerCase() !== parsed.data.email) {
    return {
      status: "success",
      message: "Ouvrez le lien reçu par e-mail pour confirmer votre adresse : vous choisirez ensuite votre mot de passe. Vos saisies sont gardées.",
    };
  }
  const pw = await supabase.auth.updateUser({ password: parsed.data.password });
  if (pw.error) {
    return {
      status: "error",
      message: pw.error.code === "weak_password" ? "Mot de passe trop faible." : "Adresse enregistrée, mais le mot de passe n'a pas pu l'être. Réessayez.",
      values,
    };
  }
  await supabase.auth.refreshSession(); // nouveau jeton : is_anonymous = false
  revalidatePath("/", "layout");
  redirect(`${HOME_ROUTE}?compte=cree`);
}

export async function requestPasswordReset(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = resetRequestSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error) };

  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${await siteUrl()}/auth/confirm?next=${encodeURIComponent("/reinitialiser-mot-de-passe")}`,
  });
  // Même réponse que le compte existe ou non (pas d'énumération des comptes).
  return {
    status: "success",
    message: "Si un compte existe pour cette adresse, un lien de réinitialisation vient d'être envoyé.",
  };
}

export async function updatePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = newPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return {
      status: "error",
      message:
        error.code === "same_password"
          ? "Choisissez un mot de passe différent de l'ancien."
          : "Le lien a expiré ou le mot de passe n'a pas pu être changé. Recommencez la procédure.",
    };
  }
  redirect(`${HOME_ROUTE}?motdepasse=modifie`);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(LOGIN_ROUTE);
}
