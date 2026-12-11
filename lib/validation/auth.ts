import { z } from "zod";

const email = z
  .string({ error: "Adresse e-mail requise." })
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: "Adresse e-mail invalide." }));

export const passwordRule = z
  .string({ error: "Mot de passe requis." })
  .min(8, { error: "8 caractères minimum." })
  .max(72, { error: "72 caractères maximum." })
  .regex(/[A-Za-z]/, { error: "Le mot de passe doit contenir au moins une lettre." })
  .regex(/[0-9]/, { error: "Le mot de passe doit contenir au moins un chiffre." });

export const signInSchema = z.object({
  email,
  password: z.string({ error: "Mot de passe requis." }).min(1, { error: "Mot de passe requis." }),
});

export const signUpSchema = z.object({
  displayName: z
    .string({ error: "Prénom requis." })
    .trim()
    .min(1, { error: "Prénom requis." })
    .max(60, { error: "60 caractères maximum." }),
  email,
  password: passwordRule,
  demoAccepted: z.literal("on", { error: "Merci de confirmer que vous n'utiliserez que des données fictives." }),
});

/** Essai sans compte → vrai compte (mêmes règles que l'inscription). */
export const trialAccountSchema = z.object({
  displayName: z.string({ error: "Prénom requis." }).trim().min(1, { error: "Prénom requis." }).max(60, { error: "60 caractères maximum." }),
  email,
  password: passwordRule,
});

export const resetRequestSchema = z.object({ email });

export const newPasswordSchema = z
  .object({ password: passwordRule, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { error: "Les deux mots de passe sont différents.", path: ["confirm"] });

export const profileSchema = z.object({
  displayName: z.string().trim().min(1, { error: "Prénom requis." }).max(60, { error: "60 caractères maximum." }),
});

export const householdSchema = z.object({
  name: z.string().trim().min(1, { error: "Nom requis." }).max(80, { error: "80 caractères maximum." }),
});

export type FormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  values?: Record<string, string>;
  /** Numéro d'envoi (côté client) : sert de clé pour remonter le formulaire. */
  nonce?: number;
};

export const initialFormState: FormState = { status: "idle" };

/** Transforme une erreur Zod en état de formulaire affichable. */
export function toFieldErrors(error: z.ZodError): FormState["fieldErrors"] {
  return z.flattenError(error).fieldErrors as FormState["fieldErrors"];
}
