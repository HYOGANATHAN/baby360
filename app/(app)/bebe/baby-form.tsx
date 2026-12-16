"use client";

import { useActionState } from "react";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { formatDuration } from "@/lib/time";
import { INTERVAL_CHOICES } from "@/lib/tracking/rhythm";
import { initialFormState } from "@/lib/validation/form-state";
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
      <fieldset className="grid gap-3 rounded-2xl border p-3">
        <legend className="px-1 text-sm font-medium">Rythme du tableau de bord</legend>
        <p className="text-xs text-muted-foreground">
          Sert au compte à rebours « Prochain repas » et « Prochain change ». En automatique, l&apos;écart suit ses habitudes, sinon un repère pour son
          âge. Simple aide à l&apos;organisation : un bébé se nourrit à la demande.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {(
            [
              ["feed_interval_min", "Écart entre deux repas", baby?.feed_interval_min ?? null],
              ["diaper_interval_min", "Écart entre deux changes", baby?.diaper_interval_min ?? null],
            ] as const
          ).map(([name, label, current]) => {
            const id = `${name}-${baby?.id ?? "nouveau"}`;
            return (
              <div key={name} className="grid gap-1.5">
                <label htmlFor={id} className="text-sm font-medium">
                  {label}
                </label>
                <select
                  id={id}
                  name={name}
                  defaultValue={current === null ? "" : String(current)}
                  aria-invalid={errors[name]?.length ? true : undefined}
                  className="h-11 rounded-xl border border-input bg-white/85 px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
                >
                  <option value="">Automatique</option>
                  {INTERVAL_CHOICES.map((m) => (
                    <option key={m} value={m}>
                      Toutes les {formatDuration(m)}
                    </option>
                  ))}
                </select>
                {errors[name]?.[0] && <p className="text-xs text-low">{errors[name][0]}</p>}
              </div>
            );
          })}
        </div>
      </fieldset>
      <Button type="submit" size="lg" disabled={pending} className="sm:justify-self-start">
        {pending ? "Enregistrement…" : baby ? "Enregistrer" : "Ajouter ce bébé"}
      </Button>
    </form>
  );
}
