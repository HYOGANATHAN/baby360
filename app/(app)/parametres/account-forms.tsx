"use client";

import { useActionState } from "react";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { initialFormState } from "@/lib/validation/form-state";
import { deleteAccount } from "./actions";

export function DeleteAccountForm({ shared }: { shared: boolean }) {
  const [state, action, pending] = useActionState(deleteAccount, initialFormState);
  return (
    <form action={action} className="grid gap-3" noValidate>
      <p className="text-sm">
        {shared
          ? "Votre compte et votre profil seront effacés. Les données du foyer (bébé, suivi, stocks…) restent aux autres membres ; celui qui gère le foyer (ou papa, ou maman) en devient le créateur, avec tous les droits."
          : "Votre compte, votre foyer et toutes ses données (bébé, suivi, santé, documents, stocks, budget, calendrier) seront effacés définitivement."}{" "}
        <strong>Cette action est irréversible.</strong> Pensez à télécharger vos données avant.
      </p>
      <FormMessage status={state.status} message={state.message} />
      <FormField
        name="confirmation"
        label="Pour confirmer, tapez SUPPRIMER"
        autoComplete="off"
        required
        errors={state.fieldErrors?.confirmation}
      />
      <Button type="submit" variant="destructive" disabled={pending} className="justify-self-start">
        {pending ? "Suppression…" : "Supprimer définitivement mon compte"}
      </Button>
    </form>
  );
}
