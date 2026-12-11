"use client";

import { BellPlusIcon, CalendarPlusIcon, CheckIcon, MapPinIcon, Trash2Icon } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { SelectField, TextareaField } from "@/components/forms/choice-fields";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { errorMessage, useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { APPOINTMENT_KINDS, type AppointmentKind, REMINDER_PRESETS } from "@/lib/calendar";
import { toParisInputValue } from "@/lib/time";
import type { FormState } from "@/lib/validation/auth";
import { cn } from "@/lib/utils";
import { deleteAppointment, markReminderDone, saveAppointment, saveReminder } from "@/app/(app)/calendrier/actions";

export type Appointment = {
  id: string;
  title: string;
  kind: string;
  baby_id: string | null;
  starts_at: string;
  ends_at: string | null;
  location: string | null;
  notes: string | null;
  reminderPreset: string;
  time: string;
};
type Baby = { id: string; first_name: string };

const KIND_OPTIONS = Object.entries(APPOINTMENT_KINDS).map(([value, k]) => ({ value, label: k.label }));
const REMINDER_OPTIONS = Object.entries(REMINDER_PRESETS).map(([value, label]) => ({ value, label }));

function useCloseOnSuccess(state: FormState, onDone?: () => void) {
  useEffect(() => {
    if (state.status === "success") onDone?.();
  }, [state, onDone]);
}

function AppointmentForm({ appointment, babies, defaultStart, onDone }: { appointment?: Appointment; babies: Baby[]; defaultStart: string; onDone: () => void }) {
  const f = useActionForm(saveAppointment);
  useCloseOnSuccess(f.state, onDone);
  const id = (k: string) => `rdv-${appointment?.id ?? "nouveau"}-${k}`;
  return (
    <form key={f.key} action={f.formAction} className="grid gap-4" noValidate>
      {appointment && <input type="hidden" name="id" value={appointment.id} />}
      <FormField id={id("titre")} name="title" label="Intitulé" placeholder="Visite chez le pédiatre" defaultValue={f.pick("title", appointment?.title)} errors={f.e.title} required />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField id={id("type")} name="kind" label="Type" options={KIND_OPTIONS} defaultValue={f.pick("kind", appointment?.kind ?? "medical")} errors={f.e.kind} />
        <SelectField
          id={id("bebe")}
          name="baby_id"
          label="Bébé concerné"
          placeholder="Tout le foyer"
          options={babies.map((b) => ({ value: b.id, label: b.first_name }))}
          defaultValue={f.pick("baby_id", appointment ? appointment.baby_id : babies.length === 1 ? babies[0].id : null)}
          errors={f.e.baby_id}
        />
        <FormField
          id={id("debut")}
          name="starts_at"
          type="datetime-local"
          label="Début"
          defaultValue={f.pick("starts_at", appointment ? toParisInputValue(new Date(appointment.starts_at)) : defaultStart)}
          errors={f.e.starts_at}
          required
        />
        <FormField
          id={id("fin")}
          name="ends_at"
          type="datetime-local"
          label="Fin (facultatif)"
          defaultValue={f.pick("ends_at", appointment?.ends_at ? toParisInputValue(new Date(appointment.ends_at)) : null)}
          errors={f.e.ends_at}
        />
        <FormField id={id("lieu")} name="location" label="Lieu" defaultValue={f.pick("location", appointment?.location)} errors={f.e.location} />
        <SelectField id={id("rappel")} name="reminder" label="Rappel" options={REMINDER_OPTIONS} defaultValue={f.pick("reminder", appointment?.reminderPreset ?? "1440")} errors={f.e.reminder} />
      </div>
      <TextareaField id={id("notes")} name="notes" label="Notes" rows={2} defaultValue={f.pick("notes", appointment?.notes)} errors={f.e.notes} />
      <p className="text-xs text-muted-foreground">Les rappels s&apos;affichent dans l&apos;application (tableau de bord et calendrier) ; aucune notification n&apos;est envoyée.</p>
      <FormMessage status={f.state.status === "error" ? "error" : "idle"} message={errorMessage(f.state)} />
      <Button type="submit" disabled={f.pending} className="w-full sm:w-auto sm:justify-self-start">
        {f.pending ? "Enregistrement…" : appointment ? "Enregistrer les modifications" : "Ajouter le rendez-vous"}
      </Button>
    </form>
  );
}

export function NewAppointmentButton({ babies, defaultStart }: { babies: Baby[]; defaultStart: string }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <CalendarPlusIcon aria-hidden /> Nouveau rendez-vous
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title="Nouveau rendez-vous">
        <AppointmentForm babies={babies} defaultStart={defaultStart} onDone={close} />
      </Dialog>
    </>
  );
}

/** Un rendez-vous dans la grille ou la liste : ouvre sa fiche (modifier, supprimer). */
export function AppointmentChip({ appointment, babies, compact = false }: { appointment: Appointment; babies: Baby[]; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const close = () => setOpen(false);
  const kind = APPOINTMENT_KINDS[appointment.kind as AppointmentKind] ?? APPOINTMENT_KINDS.other;
  const remove = () => {
    if (!window.confirm(`Supprimer définitivement le rendez-vous « ${appointment.title} » et son rappel ?`)) return;
    startTransition(async () => {
      const res = await deleteAppointment(appointment.id);
      if (res.ok) {
        toast.success("Rendez-vous supprimé.");
        close();
      } else toast.error("Le rendez-vous n'a pas pu être supprimé.");
    });
  };
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "w-full rounded-lg text-left text-xs leading-tight hover:ring-2 hover:ring-sage-strong/40",
          kind.tone,
          compact ? "min-h-6 truncate px-1.5 py-1" : "flex min-h-11 items-center gap-2 px-3 py-2 text-sm",
        )}
        aria-label={`${appointment.title}, ${appointment.time}, ${kind.label}`}
      >
        <span className="font-semibold tabular-nums">{appointment.time}</span> {appointment.title}
        {!compact && appointment.location && (
          <span className="ml-auto inline-flex items-center gap-1 text-xs opacity-80">
            <MapPinIcon className="size-3" aria-hidden />
            {appointment.location}
          </span>
        )}
      </button>
      <Dialog open={open} onOpenChange={setOpen} title={appointment.title} description={`${kind.label} · ${appointment.time}`}>
        <div className="grid gap-4">
          <AppointmentForm appointment={appointment} babies={babies} defaultStart="" onDone={close} />
          <Button variant="outline" onClick={remove} disabled={pending} className="w-full sm:w-auto sm:justify-self-start">
            <Trash2Icon aria-hidden /> Supprimer le rendez-vous
          </Button>
        </div>
      </Dialog>
    </>
  );
}

function ReminderForm({ defaultAt, onDone }: { defaultAt: string; onDone: () => void }) {
  const f = useActionForm(saveReminder);
  useCloseOnSuccess(f.state, onDone);
  return (
    <form key={f.key} action={f.formAction} className="grid gap-4" noValidate>
      <FormField id="rappel-titre" name="title" label="Rappel" placeholder="Renouveler l'ordonnance" defaultValue={f.pick("title", null)} errors={f.e.title} required />
      <FormField id="rappel-date" name="remind_at" type="datetime-local" label="Date et heure" defaultValue={f.pick("remind_at", defaultAt)} errors={f.e.remind_at} required />
      <FormMessage status={f.state.status === "error" ? "error" : "idle"} message={errorMessage(f.state)} />
      <Button type="submit" disabled={f.pending} className="w-full sm:w-auto sm:justify-self-start">
        {f.pending ? "Enregistrement…" : "Ajouter le rappel"}
      </Button>
    </form>
  );
}

export function NewReminderButton({ defaultAt }: { defaultAt: string }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <BellPlusIcon aria-hidden /> Rappel
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title="Nouveau rappel">
        <ReminderForm defaultAt={defaultAt} onDone={close} />
      </Dialog>
    </>
  );
}

export function ReminderDoneButton({ id, title }: { id: string; title: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="outline"
      disabled={pending}
      aria-label={`Marquer comme fait : ${title}`}
      onClick={() =>
        startTransition(async () => {
          const res = await markReminderDone(id);
          if (res.ok) toast.success("Rappel terminé.");
          else toast.error("Le rappel n'a pas pu être mis à jour.");
        })
      }
    >
      <CheckIcon aria-hidden /> Fait
    </Button>
  );
}
