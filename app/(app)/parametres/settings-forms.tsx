"use client";

import { useActionState } from "react";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { initialFormState } from "@/lib/validation/form-state";
import { updateHousehold, updateProfile } from "./actions";

export function ProfileForm({ displayName }: { displayName: string }) {
  const [state, action, pending] = useActionState(updateProfile, initialFormState);
  return (
    <form action={action} className="grid gap-4">
      <FormMessage status={state.status} message={state.message} />
      <FormField
        name="displayName"
        label="Prénom affiché"
        maxLength={60}
        required
        defaultValue={displayName}
        errors={state.fieldErrors?.displayName}
      />
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? "Enregistrement…" : "Enregistrer"}
      </Button>
    </form>
  );
}

export function HouseholdForm({ name, canEdit }: { name: string; canEdit: boolean }) {
  const [state, action, pending] = useActionState(updateHousehold, initialFormState);
  return (
    <form action={action} className="grid gap-4">
      <FormMessage status={state.status} message={state.message} />
      <FormField
        name="name"
        label="Nom du foyer"
        maxLength={80}
        required
        disabled={!canEdit}
        defaultValue={name}
        hint={canEdit ? undefined : "Seul le propriétaire du foyer peut le renommer."}
        errors={state.fieldErrors?.name}
      />
      {canEdit && (
        <Button type="submit" disabled={pending} className="justify-self-start">
          {pending ? "Enregistrement…" : "Enregistrer"}
        </Button>
      )}
    </form>
  );
}
