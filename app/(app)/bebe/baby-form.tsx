"use client";

import { useActionState } from "react";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { initialFormState } from "@/lib/validation/auth";
import type { Baby } from "@/types/app";
import { saveBaby } from "./actions";

const fmt = (v: number | null) => (v === null ? "" : String(v).replace(".", ","));

export function BabyForm({ baby, todayKey }: { baby?: Baby; todayKey: string }) {
  const [state, action, pending] = useActionState(saveBaby, initialFormState);
  const errors = state.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-4" noValidate>
      {baby && <input type="hidden" name="id" value={baby.id} />}
      <FormMessage status={state.status} message={state.message} />
      <FormField name="first_name" label="Prénom" required maxLength={40} defaultValue={baby?.first_name} errors={errors.first_name} />
      <FormField
        name="birth_date"
        type="date"
        label="Date de naissance"
        required
        max={todayKey}
        defaultValue={baby?.birth_date}
        errors={errors.birth_date}
      />
      <fieldset className="grid gap-1.5">
        <legend className="text-sm font-medium">Sexe (facultatif)</legend>
        <div className="flex flex-wrap gap-2">
          {[
            ["female", "Fille"],
            ["male", "Garçon"],
            ["", "Non précisé"],
          ].map(([value, label]) => (
            <label
              key={value}
              className="flex h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm has-checked:border-sage-strong has-checked:bg-sage-soft has-checked:font-semibold"
            >
              <input type="radio" name="sex" value={value} defaultChecked={(baby?.sex ?? "") === value} className="accent-[var(--sage-strong)]" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          name="birth_weight_kg"
          label="Poids de naissance (kg)"
          inputMode="decimal"
          placeholder="3,4"
          defaultValue={fmt(baby?.birth_weight_kg ?? null)}
          errors={errors.birth_weight_kg}
        />
        <FormField
          name="birth_length_cm"
          label="Taille de naissance (cm)"
          inputMode="decimal"
          placeholder="50"
          defaultValue={fmt(baby?.birth_length_cm ?? null)}
          errors={errors.birth_length_cm}
        />
      </div>
      <FormField
        name="due_date"
        type="date"
        label="Date prévue d'accouchement (facultatif)"
        hint="Utile pour les bébés nés avant terme."
        defaultValue={baby?.due_date ?? ""}
        errors={errors.due_date}
      />
      <Button type="submit" size="lg" disabled={pending} className="sm:justify-self-start">
        {pending ? "Enregistrement…" : baby ? "Enregistrer" : "Ajouter ce bébé"}
      </Button>
    </form>
  );
}
