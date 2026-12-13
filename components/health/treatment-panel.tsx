"use client";

import { CalendarClockIcon, CheckCircle2Icon, PlusIcon, Trash2Icon } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { toast } from "sonner";
import { deleteTreatment, saveTreatment } from "@/app/(app)/suivi/treatment-actions";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { DiaperPhotoField, type PhotoChoice } from "@/components/tracking/diaper-photo-field";
import {
  FREQUENCIES,
  type Frequency,
  type GivenDose,
  type Slot,
  slotsFor,
  MEDICATION_PRESETS,
  SLOTS,
  SLOT_DEFAULT_TIMES,
  SLOT_LABELS,
  type Treatment,
  doseLabel,
  formatIn,
  medicationPlan,
  scheduleLabel,
  slotTime,
} from "@/lib/health/treatments";
import { LATE_AFTER_MIN } from "@/lib/health/treatments";
import { formatDate, formatTime, parisDayKey } from "@/lib/time";
import { type FormState, initialFormState } from "@/lib/validation/auth";
import { GiveDoseButton } from "./give-dose-button";
import { MedicationThumb } from "./medication-thumb";

/** Noms proposés en un geste ; le choix remplit le champ, qui reste modifiable. */
export function MedicationNameChips({ onPick, names = MEDICATION_PRESETS }: { onPick: (name: string) => void; names?: readonly string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Médicaments fréquents">
      {names.map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onPick(n)}
          className="rounded-full border bg-white/80 px-3 py-1.5 text-xs font-semibold hover:bg-sage-soft focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          {n}
        </button>
      ))}
    </div>
  );
}

const period = (t: Treatment) => (t.ends_on ? `Du ${formatDate(t.starts_on)} au ${formatDate(t.ends_on)}` : `Depuis le ${formatDate(t.starts_on)}, sans date de fin`);

/** Pastille de choix exclusif, contrôlée (radio natif masqué). */
function Pill({ name, value, checked, onSelect, children }: { name: string; value: string; checked: boolean; onSelect: () => void; children: React.ReactNode }) {
  return (
    <label className="flex h-11 cursor-pointer items-center rounded-xl border px-3.5 text-sm has-checked:border-sage-strong has-checked:bg-sage-soft has-checked:font-semibold has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
      <input type="radio" name={name} value={value} checked={checked} onChange={onSelect} className="sr-only" />
      {children}
    </label>
  );
}

function TreatmentForm({ babyId, photoAllowed, onDone }: { babyId: string; photoAllowed: boolean; onDone: () => void }) {
  const today = parisDayKey(new Date());
  const [name, setName] = useState("");
  const [frequency, setFrequency] = useState<Frequency>("once");
  const [onceSlot, setOnceSlot] = useState<Slot>("morning");
  const [custom, setCustom] = useState<Record<Slot, number>>({ morning: 1, noon: 0, evening: 1 });
  const [times, setTimes] = useState<Record<Slot, string>>({ ...SLOT_DEFAULT_TIMES });
  const [photo, setPhoto] = useState<PhotoChoice>({ blob: null, removeExisting: false, busy: false });
  const counts = frequency === "custom" ? custom : slotsFor(frequency, onceSlot);
  const shownSlots = frequency === "custom" ? SLOTS : SLOTS.filter((slot) => counts[slot] > 0);

  const [state, action, pending] = useActionState(async (prev: FormState, fd: FormData) => {
    const result = await saveTreatment(prev, fd);
    if (result.status === "success") {
      toast.success(result.message);
      onDone();
    }
    return result;
  }, initialFormState);
  const e = state.fieldErrors ?? {};
  const v = state.values ?? {};

  return (
    <form
      action={(fd) => {
        if (photo.blob) fd.set("photo", photo.blob, photo.blob.type === "image/jpeg" ? "medicament.jpg" : "medicament");
        action(fd);
      }}
      className="grid gap-4 rounded-2xl border bg-white/60 p-3"
      noValidate
      aria-label="Nouveau traitement"
    >
      <input type="hidden" name="baby_id" value={babyId} />
      {SLOTS.map((slot) => (
        <input key={slot} type="hidden" name={slot} value={counts[slot]} />
      ))}
      <FormMessage status={state.status === "error" ? "error" : "idle"} message={state.status === "error" ? state.message : undefined} />
      <div className="grid gap-2">
        <FormField id="traitement-nom" name="name" label="Médicament" maxLength={80} value={name} onChange={(ev) => setName(ev.target.value)} errors={e.name} />
        <MedicationNameChips onPick={setName} />
      </div>
      <FormField id="traitement-dose" name="dose" label="Dose (facultatif)" maxLength={40} placeholder="1 goutte, 2,5 ml…" defaultValue={v.dose} errors={e.dose} />
      <div className="grid grid-cols-2 gap-3">
        <FormField id="traitement-debut" name="starts_on" type="date" label="Début" required defaultValue={v.starts_on ?? today} errors={e.starts_on} />
        <FormField id="traitement-fin" name="ends_on" type="date" label="Fin (facultatif)" hint="Vide : sans fin." defaultValue={v.ends_on} errors={e.ends_on} />
      </div>

      <fieldset className="grid gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">Combien de fois par jour ?</legend>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(FREQUENCIES) as Frequency[]).map((f) => (
            <Pill key={f} name="frequency" value={f} checked={frequency === f} onSelect={() => setFrequency(f)}>
              {FREQUENCIES[f]}
            </Pill>
          ))}
        </div>
      </fieldset>

      {frequency === "once" && (
        <fieldset className="grid gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">À quel moment ?</legend>
          <div className="flex flex-wrap gap-2">
            {SLOTS.map((slot) => (
              <Pill key={slot} name="once_slot" value={slot} checked={onceSlot === slot} onSelect={() => setOnceSlot(slot)}>
                {SLOT_LABELS[slot]}
              </Pill>
            ))}
          </div>
        </fieldset>
      )}

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">{frequency === "custom" ? "Prises et heures" : "Heure des prises"}</legend>
        {SLOTS.map((slot) =>
          shownSlots.includes(slot) ? (
            <div key={slot} className={frequency === "custom" ? "grid grid-cols-[4rem_1fr_7rem] items-center gap-2" : "grid grid-cols-[4rem_7rem] items-center gap-2"}>
              <span className="text-sm font-semibold">{SLOT_LABELS[slot]}</span>
              {frequency === "custom" && (
                <select
                  aria-label={`Nombre de prises : ${SLOT_LABELS[slot].toLowerCase()}`}
                  value={custom[slot]}
                  onChange={(ev) => setCustom({ ...custom, [slot]: Number(ev.target.value) })}
                  className="h-11 rounded-2xl border bg-white/85 px-3 text-base md:text-sm"
                >
                  <option value="0">Aucune</option>
                  <option value="1">1 prise</option>
                  <option value="2">2 prises</option>
                  <option value="3">3 prises</option>
                </select>
              )}
              <input
                type="time"
                name={`${slot}_at`}
                aria-label={`Heure : ${SLOT_LABELS[slot].toLowerCase()}`}
                value={times[slot]}
                onChange={(ev) => setTimes({ ...times, [slot]: ev.target.value })}
                className="h-11 rounded-2xl border bg-white/85 px-3 text-base md:text-sm"
              />
            </div>
          ) : (
            <input key={slot} type="hidden" name={`${slot}_at`} value={times[slot]} />
          ),
        )}
        {(e.morning || e.noon_at) && (
          <p className="text-xs font-medium text-destructive" role="alert">
            {(e.morning ?? e.noon_at)?.[0]}
          </p>
        )}
      </fieldset>

      <DiaperPhotoField
        hasExisting={false}
        allowed={photoAllowed}
        errors={e.photo}
        onChange={setPhoto}
        legend="Photo du médicament (facultatif)"
        subject="du médicament"
      />

      <p className="text-xs text-muted-foreground">Suivez l&apos;ordonnance ou l&apos;avis de votre médecin ou pharmacien pour la dose et la durée.</p>
      <Button type="submit" disabled={pending || photo.busy} className="w-full">
        {pending ? (photo.blob ? "Envoi de la photo…" : "Enregistrement…") : "Enregistrer le traitement"}
      </Button>
    </form>
  );
}

/**
 * Traitements du bébé dans la fenêtre Médicament : prises du jour à noter,
 * prochaine prise, liste des traitements, création. `children` = saisie ponctuelle.
 */
export function TreatmentPanel({
  babyId,
  treatments,
  given,
  photoAllowed = true,
  children,
}: {
  babyId: string;
  treatments: Treatment[];
  given: GivenDose[];
  /** false pour un essai sans compte (aucun fichier enregistré). */
  photoAllowed?: boolean;
  children: React.ReactNode;
}) {
  const [creating, setCreating] = useState(false);
  const [deleting, startDelete] = useTransition();
  const now = new Date();
  const plan = medicationPlan(treatments, given, now);

  function remove(t: Treatment) {
    if (!window.confirm(`Supprimer le traitement « ${t.name} » ? Les prises déjà notées restent dans l'historique.`)) return;
    startDelete(async () => {
      const result = await deleteTreatment(t.id);
      if (result.ok) toast.success("Traitement supprimé.");
      else toast.error("Le traitement n'a pas pu être supprimé.");
    });
  }

  return (
    <div className="grid gap-5">
      <section aria-label="Traitements" className="grid gap-3 rounded-2xl bg-muted p-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <CalendarClockIcon className="size-4" aria-hidden /> Traitements
          </h3>
          {!creating && (
            <Button type="button" size="sm" variant="outline" onClick={() => setCreating(true)}>
              <PlusIcon aria-hidden /> Nouveau traitement
            </Button>
          )}
        </div>

        {plan.next && (
          <p className="rounded-xl bg-white/80 px-3 py-2 text-sm" role="status">
            Prochaine prise : <strong>{doseLabel(plan.next)}</strong> ({SLOT_LABELS[plan.next.slot].toLowerCase()}) à {formatTime(plan.next.at)}
            {plan.next.day !== parisDayKey(now) && ` le ${formatDate(plan.next.day)}`}, <strong>{formatIn(plan.next.at, now)}</strong>.
          </p>
        )}

        {plan.today.length > 0 && (
          <ul aria-label="Prises d'aujourd'hui" className="grid gap-2">
            {plan.today.map((d) => {
              const late = !d.given && now.getTime() - d.at.getTime() > LATE_AFTER_MIN * 60_000;
              return (
                <li key={`${d.treatment.id}-${d.slot}`} className="flex flex-wrap items-center gap-2 rounded-xl bg-white/80 px-3 py-2">
                  <MedicationThumb treatment={d.treatment} />
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="font-semibold">{doseLabel(d)}</span>
                    <span className="block text-xs text-muted-foreground">
                      {SLOT_LABELS[d.slot]} · {slotTime(d.treatment, d.slot)}
                      {d.treatment.dose && ` · ${d.treatment.dose}`}
                      {late && <span className="font-semibold text-warn"> · en retard</span>}
                    </span>
                  </span>
                  {d.given ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-ok">
                      <CheckCircle2Icon className="size-4" aria-hidden /> Donnée
                    </span>
                  ) : (
                    <GiveDoseButton treatmentId={d.treatment.id} slot={d.slot} label={`${d.treatment.name}, ${SLOT_LABELS[d.slot].toLowerCase()}`} />
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {creating && <TreatmentForm babyId={babyId} photoAllowed={photoAllowed} onDone={() => setCreating(false)} />}

        {treatments.length > 0 ? (
          <ul aria-label="Liste des traitements" className="grid gap-1.5">
            {treatments.map((t) => (
              <li key={t.id} className="flex items-center gap-2 text-sm">
                <MedicationThumb treatment={t} className="size-9" />
                <span className="min-w-0 flex-1">
                  <span className="font-semibold">{t.name}</span>
                  {t.dose && ` · ${t.dose}`}
                  <span className="block text-xs text-muted-foreground">
                    {scheduleLabel(t)} · {period(t)}
                  </span>
                </span>
                <Button type="button" size="icon" variant="ghost" disabled={deleting} onClick={() => remove(t)} aria-label={`Supprimer le traitement : ${t.name}`}>
                  <Trash2Icon aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          !creating && <p className="text-xs text-muted-foreground">Vitamine D tous les jours, antibiotique pendant 7 jours… : créez un traitement pour savoir quand donner la prochaine prise.</p>
        )}
      </section>

      {!creating && (
        <section aria-label="Prise ponctuelle" className="grid gap-3">
          <h3 className="text-sm font-bold">Prise ponctuelle</h3>
          {children}
        </section>
      )}
    </div>
  );
}
