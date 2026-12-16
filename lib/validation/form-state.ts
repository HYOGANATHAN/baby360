/** État d'un formulaire envoyé à une action serveur (sans zod : utilisable dans le navigateur). */
export type FormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  values?: Record<string, string>;
  /** Numéro d'envoi (côté client) : sert de clé pour remonter le formulaire. */
  nonce?: number;
};

export const initialFormState: FormState = { status: "idle" };
