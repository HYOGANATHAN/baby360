"use client";

import { useActionState, useEffect } from "react";
import { toast } from "sonner";
import { type FormState, initialFormState } from "@/lib/validation/form-state";

type Action = (prev: FormState, fd: FormData) => Promise<FormState>;

/**
 * État commun : message de succès en toast. Le formulaire est remonté après
 * chaque envoi (clé = numéro d'envoi) : il reprend les valeurs saisies après
 * une erreur — listes déroulantes comprises — et se vide après un ajout.
 */
export function useActionForm(action: Action) {
  const [state, formAction, pending] = useActionState(
    async (prev: FormState, fd: FormData): Promise<FormState> => ({ ...(await action(prev, fd)), nonce: (prev.nonce ?? 0) + 1 }),
    initialFormState,
  );
  useEffect(() => {
    if (state.status === "success") toast.success(state.message);
  }, [state]);
  const v = state.status === "error" ? state.values : undefined;
  const pick = (key: string, initial: string | number | null | undefined) => v?.[key] ?? (initial == null ? "" : String(initial));
  const checked = (key: string, initial: boolean) => (v ? v[key] === "on" : initial);
  return { state, formAction, pending, key: state.nonce ?? 0, e: state.fieldErrors ?? {}, pick, checked };
}

/** Message d'erreur général d'un état de formulaire. */
export const errorMessage = (state: FormState) => (state.status === "error" ? state.message : undefined);
