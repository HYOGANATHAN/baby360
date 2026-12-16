"use client";

import { useActionState } from "react";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { initialFormState } from "@/lib/validation/form-state";
import { requestPasswordReset } from "../actions";

export function ResetRequestForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, initialFormState);
  if (state.status === "success") return <FormMessage status="success" message={state.message} />;
  return (
    <form action={action} className="grid gap-4" noValidate>
      <FormMessage status={state.status} message={state.message} />
      <FormField
        name="email"
        type="email"
        label="Adresse e-mail"
        autoComplete="email"
        required
        errors={state.fieldErrors?.email}
      />
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending ? "Envoi…" : "Recevoir le lien"}
      </Button>
    </form>
  );
}
