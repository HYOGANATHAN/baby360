"use client";

import { useActionState } from "react";
import { createAccountFromTrial } from "@/app/(auth)/actions";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { initialFormState } from "@/lib/validation/form-state";

/** Essai sans compte → vrai compte, en gardant toutes les saisies. */
export function TrialAccountForm() {
  const [state, action, pending] = useActionState(createAccountFromTrial, initialFormState);
  if (state.status === "success") return <FormMessage status="success" message={state.message} />;
  return (
    <form action={action} className="grid gap-4" noValidate>
      <FormMessage status={state.status} message={state.message} />
      <FormField
        name="displayName"
        label="Votre prénom"
        autoComplete="given-name"
        maxLength={60}
        required
        defaultValue={state.values?.displayName}
        errors={state.fieldErrors?.displayName}
      />
      <FormField
        name="email"
        type="email"
        label="Adresse e-mail"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
        errors={state.fieldErrors?.email}
      />
      <FormField
        name="password"
        type="password"
        label="Mot de passe"
        autoComplete="new-password"
        hint="8 caractères minimum, avec au moins une lettre et un chiffre."
        required
        errors={state.fieldErrors?.password}
      />
      <Button type="submit" size="lg" disabled={pending} className="sm:justify-self-start">
        {pending ? "Création…" : "Créer mon compte et garder mes saisies"}
      </Button>
    </form>
  );
}
