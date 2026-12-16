"use client";

import { useActionState } from "react";
import { updatePassword } from "@/app/(auth)/actions";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { initialFormState } from "@/lib/validation/form-state";

export function NewPasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, initialFormState);
  return (
    <form action={action} className="grid gap-4" noValidate>
      <FormMessage status={state.status} message={state.message} />
      <FormField
        name="password"
        type="password"
        label="Nouveau mot de passe"
        autoComplete="new-password"
        hint="8 caractères minimum, avec au moins une lettre et un chiffre."
        required
        errors={state.fieldErrors?.password}
      />
      <FormField
        name="confirm"
        type="password"
        label="Confirmer le mot de passe"
        autoComplete="new-password"
        required
        errors={state.fieldErrors?.confirm}
      />
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? "Enregistrement…" : "Changer le mot de passe"}
      </Button>
    </form>
  );
}
