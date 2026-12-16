"use client";

import { useActionState } from "react";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { initialFormState } from "@/lib/validation/form-state";
import { signUp } from "../actions";

export function SignUpForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(signUp, initialFormState);
  if (state.status === "success") return <FormMessage status="success" message={state.message} />;
  return (
    <form action={action} className="grid gap-4" noValidate>
      <input type="hidden" name="next" value={next} />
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
      <label className="flex items-start gap-2.5 text-sm text-muted-foreground">
        <input type="checkbox" name="demoAccepted" className="mt-0.5 size-4 accent-[var(--sage-strong)]" />
        <span>
          Je comprends que Baby 360 est une démonstration et je n&apos;y saisirai aucune donnée médicale réelle.
        </span>
      </label>
      {state.fieldErrors?.demoAccepted && (
        <p className="-mt-2 text-xs font-medium text-destructive" role="alert">
          {state.fieldErrors.demoAccepted[0]}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending ? "Création…" : "Créer mon compte"}
      </Button>
    </form>
  );
}
