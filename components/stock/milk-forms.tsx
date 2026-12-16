"use client";

import { MilkIcon, SnowflakeIcon, Trash2Icon } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { SelectField } from "@/components/forms/choice-fields";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { errorMessage, useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { MILK_STORAGE, type MilkStorage } from "@/lib/milk";
import type { FormState } from "@/lib/validation/form-state";
import { addMilk, discardMilk, moveMilk, recordMilkUse } from "@/app/(app)/stocks/lait/actions";

const STORAGE_OPTIONS = Object.entries(MILK_STORAGE).map(([value, s]) => ({ value, label: `${s.label} (${s.hint})` }));

function useCloseOnSuccess(state: FormState, onDone: () => void) {
  useEffect(() => {
    if (state.status === "success") onDone();
  }, [state, onDone]);
}

function Footer({ pending, label, state }: { pending: boolean; label: string; state: FormState }) {
  return (
    <div className="grid gap-2">
      <FormMessage status={state.status === "error" ? "error" : "idle"} message={errorMessage(state)} />
      <Button type="submit" disabled={pending} className="w-full sm:w-auto sm:justify-self-start">
        {pending ? "Enregistrement…" : label}
      </Button>
    </div>
  );
}

export function AddMilkButton({ now }: { now: string }) {
  const [open, setOpen] = useState(false);
  const f = useActionForm(addMilk);
  useCloseOnSuccess(f.state, () => setOpen(false));
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <MilkIcon aria-hidden /> Ajouter du lait tiré
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title="Ajouter du lait tiré" description="Un contenant (biberon, sachet, pot).">
        <form key={f.key} action={f.formAction} className="grid gap-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="lait-volume" name="volume_ml" label="Quantité (ml)" inputMode="numeric" defaultValue={f.pick("volume_ml", null)} errors={f.e.volume_ml} required />
            <FormField id="lait-date" name="pumped_at" type="datetime-local" label="Tiré le" max={now} defaultValue={f.pick("pumped_at", now)} errors={f.e.pumped_at} required />
          </div>
          <SelectField id="lait-lieu" name="storage" label="Conservation" options={STORAGE_OPTIONS} defaultValue={f.pick("storage", "fridge")} errors={f.e.storage} />
          <Footer pending={f.pending} label="Ajouter au stock" state={f.state} />
        </form>
      </Dialog>
    </>
  );
}

type Container = { id: string; label: string; storage: MilkStorage; remaining_ml: number };

export function MilkActions({ container }: { container: Container }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const f = useActionForm(recordMilkUse);
  useCloseOnSuccess(f.state, () => setOpen(false));
  const discard = () => {
    if (!window.confirm(`Jeter les ${container.remaining_ml} ml restants de ce contenant (${container.label}) ?`)) return;
    startTransition(async () => {
      const res = await discardMilk(container.id);
      if (res.ok) toast.success("Contenant jeté.");
      else toast.error("Le contenant n'a pas pu être jeté.");
    });
  };
  const freeze = () =>
    startTransition(async () => {
      const res = await moveMilk(container.id, "freezer");
      if (res.ok) toast.success("Déplacé au congélateur.");
      else toast.error("Le contenant n'a pas pu être déplacé.");
    });
  return (
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => setOpen(true)} aria-label={`Utiliser : ${container.label}`}>
        <MilkIcon aria-hidden /> Utiliser
      </Button>
      {container.storage !== "freezer" && (
        <Button variant="outline" disabled={pending} onClick={freeze} aria-label={`Congeler : ${container.label}`}>
          <SnowflakeIcon aria-hidden /> Congeler
        </Button>
      )}
      <Button variant="ghost" size="icon" disabled={pending} onClick={discard} aria-label={`Jeter : ${container.label}`}>
        <Trash2Icon aria-hidden />
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title="Utiliser du lait" description={container.label}>
        <form key={f.key} action={f.formAction} className="grid gap-4" noValidate>
          <input type="hidden" name="stock_id" value={container.id} />
          <FormField
            id={`lait-utilise-${container.id}`}
            name="volume_ml"
            label="Quantité utilisée (ml)"
            inputMode="numeric"
            hint={`${container.remaining_ml} ml dans ce contenant.`}
            defaultValue={f.pick("volume_ml", container.remaining_ml)}
            errors={f.e.volume_ml}
            required
          />
          <Footer pending={f.pending} label="Enregistrer" state={f.state} />
        </form>
      </Dialog>
    </div>
  );
}
