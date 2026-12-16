"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { addGrowthRecord } from "@/app/(app)/bebe/actions";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { initialFormState } from "@/lib/validation/form-state";

/** Nouvelle mesure (poids, taille, périmètre crânien) : depuis Statistiques ou la saisie rapide. */
export function GrowthForm({ babyId, todayKey, onDone }: { babyId: string; todayKey: string; onDone?: () => void }) {
  const [state, action, pending] = useActionState(addGrowthRecord, initialFormState);
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();
  useEffect(() => {
    if (state.status === "success") {
      toast.success(state.message, onDone ? { action: { label: "Voir la courbe", onClick: () => router.push("/statistiques#croissance") } } : undefined);
      formRef.current?.reset();
      onDone?.();
    }
  }, [state, onDone, router]);
  const e = state.fieldErrors ?? {};
  return (
    <form ref={formRef} action={action} className="grid gap-3" noValidate>
      <input type="hidden" name="baby_id" value={babyId} />
      <FormMessage status={state.status === "error" ? "error" : "idle"} message={state.status === "error" ? state.message : undefined} />
      <FormField name="measured_on" type="date" label="Date de la mesure" max={todayKey} defaultValue={todayKey} errors={e.measured_on} />
      <div className="grid grid-cols-3 gap-2">
        <FormField name="weight_kg" label="Poids (kg)" inputMode="decimal" placeholder="5,2" errors={e.weight_kg} />
        <FormField name="length_cm" label="Taille (cm)" inputMode="decimal" placeholder="58" errors={e.length_cm} />
        <FormField name="head_cm" label="Crâne (cm)" inputMode="decimal" placeholder="39" errors={e.head_cm} />
      </div>
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? "Enregistrement…" : "Ajouter la mesure"}
      </Button>
    </form>
  );
}
