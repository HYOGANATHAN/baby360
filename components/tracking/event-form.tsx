"use client";

import { randomId } from "@/lib/random-id";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { saveEvent } from "@/app/(app)/suivi/actions";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { type BabyEventData, DIAPER_KINDS, type EventType, MILK_TYPES, PUMP_SIDES, SLEEP_KINDS } from "@/lib/tracking/events";
import { initialFormState } from "@/lib/validation/form-state";
import { MAX_PRISES, type Prise, type PriseRow, priseTime, readPrises } from "@/lib/tracking/prises";
import { toParisInputValue } from "@/lib/time";
import { PlusIcon, XIcon } from "lucide-react";
import { DiaperPhotoField, type PhotoChoice } from "./diaper-photo-field";
import { MedicationNameChips } from "@/components/health/treatment-panel";

export type EventFormInitial = {
  id: string;
  started_at: string; // valeur datetime-local (heure de Paris)
  ended_at?: string;
  data: BabyEventData;
  hasPhoto?: boolean;
};

const BOTTLE_PRESETS = [60, 90, 120, 150, 180, 210];

/** Choix exclusif sous forme de grosses pastilles tactiles (boutons radio natifs). */
export function Choice({
  name,
  legend,
  options,
  defaultValue,
  errors,
}: {
  name: string;
  legend: string;
  options: Record<string, string>;
  defaultValue?: string;
  errors?: string[];
}) {
  return (
    <fieldset className="grid gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {Object.entries(options).map(([value, label]) => (
          <label
            key={value}
            className="flex h-11 cursor-pointer items-center rounded-xl border px-3.5 text-sm has-checked:border-sage-strong has-checked:bg-sage-soft has-checked:font-semibold has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
          >
            <input type="radio" name={name} value={value} defaultChecked={defaultValue === value} className="sr-only" />
            {label}
          </label>
        ))}
      </div>
      {errors?.length ? (
        <p className="text-xs font-medium text-destructive" role="alert">
          {errors[0]}
        </p>
      ) : null}
    </fieldset>
  );
}

const str = (v: unknown) => (v === undefined || v === null || typeof v === "object" ? undefined : String(v).replace(".", ","));

/** Quantité (avec quantités rapides) et type de lait d'un biberon : saisie et arrêt du chronomètre. */
export function BottleFields({
  volume,
  onVolume,
  milkType = "formula",
  errors = {},
  prises,
}: {
  volume: string;
  onVolume: (value: string) => void;
  milkType?: string;
  errors?: Record<string, string[] | undefined>;
  /** Éditeur des prises (biberon bu en plusieurs fois) : heure de début et prises déjà enregistrées. */
  prises?: { startTime: string; initial: Prise[] };
}) {
  const [rows, setRows] = useState<PriseRow[]>(() => (prises?.initial ?? []).map((p) => ({ time: priseTime(p.at), ml: String(p.ml) })));
  const multi = rows.length >= 2;

  function update(next: PriseRow[]) {
    if (next.length < 2) {
      // Une seule prise : retour à la saisie simple, avec sa quantité.
      setRows([]);
      if (next[0]?.ml) onVolume(next[0].ml);
      return;
    }
    setRows(next);
    const total = next.reduce((sum, r) => sum + (Number(r.ml.replace(",", ".")) || 0), 0);
    onVolume(total > 0 ? String(Math.round(total)) : "");
  }

  function addPrise() {
    const now = toParisInputValue(new Date()).slice(11, 16);
    update(multi ? [...rows, { time: now, ml: "" }] : [{ time: prises?.startTime ?? now, ml: volume }, { time: now, ml: "" }]);
  }

  return (
    <>
      <div className="grid gap-1.5">
        <FormField
          name="volume_ml"
          label={multi ? "Quantité totale (ml)" : "Quantité (ml)"}
          inputMode="numeric"
          required
          readOnly={multi}
          hint={multi ? "Somme des prises." : undefined}
          value={volume}
          onChange={(ev) => onVolume(ev.target.value)}
          errors={errors.volume_ml}
        />
        {!multi && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Quantités rapides">
            {BOTTLE_PRESETS.map((ml) => (
              <Button key={ml} type="button" size="sm" variant={volume === String(ml) ? "default" : "outline"} onClick={() => onVolume(String(ml))}>
                {ml} ml
              </Button>
            ))}
          </div>
        )}
      </div>
      {prises && (
        <fieldset className="grid gap-2 rounded-2xl border p-3">
          <legend className="px-1 text-sm font-medium">Prises</legend>
          {multi ? (
            <>
              <input type="hidden" name="prises" value={JSON.stringify(rows)} />
              <ol className="grid gap-2" aria-label="Prises du biberon">
                {rows.map((row, i) => (
                  <li key={i} className="grid grid-cols-[auto_1fr_1fr_auto] items-center gap-2">
                    <span className="w-14 text-xs font-semibold">{i === 0 ? "1re prise" : `${i + 1}e prise`}</span>
                    <input
                      type="time"
                      aria-label={`Heure de la prise ${i + 1}`}
                      value={row.time}
                      onChange={(ev) => update(rows.map((r, j) => (j === i ? { ...r, time: ev.target.value } : r)))}
                      className="h-11 min-w-0 rounded-xl border bg-white/80 px-2 text-sm tabular-nums"
                    />
                    <input
                      inputMode="numeric"
                      placeholder="ml"
                      aria-label={`Quantité de la prise ${i + 1} (ml)`}
                      value={row.ml}
                      onChange={(ev) => update(rows.map((r, j) => (j === i ? { ...r, ml: ev.target.value } : r)))}
                      className="h-11 min-w-0 rounded-xl border bg-white/80 px-3 text-sm tabular-nums"
                    />
                    <Button type="button" variant="ghost" size="icon" onClick={() => update(rows.filter((_, j) => j !== i))} aria-label={`Retirer la prise ${i + 1}`}>
                      <XIcon />
                    </Button>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">Bu en plusieurs fois ? Notez chaque prise avec son heure et sa quantité.</p>
          )}
          {errors.prises?.length ? (
            <p className="text-xs font-medium text-destructive" role="alert">
              {errors.prises[0]}
            </p>
          ) : null}
          {rows.length < MAX_PRISES && (
            <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={addPrise}>
              <PlusIcon /> {multi ? "Ajouter une prise" : "Plusieurs prises"}
            </Button>
          )}
        </fieldset>
      )}
      <Choice name="milk_type" legend="Lait" options={MILK_TYPES} defaultValue={milkType} errors={errors.milk_type} />
    </>
  );
}

/** Durée en minutes entre deux valeurs datetime-local (édition d'un biberon chronométré). */
function minutesBetween(start?: string, end?: string): string | undefined {
  if (!start || !end) return undefined;
  const ms = new Date(end).getTime() - new Date(start).getTime();
  return Number.isFinite(ms) && ms > 0 ? String(Math.round(ms / 60_000)) : undefined;
}

export function EventForm({
  type,
  babyId,
  defaultStart,
  initial,
  onDone,
  photoAllowed = true,
  prefill,
}: {
  type: EventType;
  babyId: string;
  defaultStart: string;
  initial?: EventFormInitial;
  onDone: () => void;
  /** false pour un essai sans compte (aucun fichier enregistré). */
  photoAllowed?: boolean;
  /** Valeurs proposées (saisie vocale) pour une nouvelle activité. */
  prefill?: { started_at: string; ended_at?: string; data: Record<string, string | number> };
}) {
  const [state, action, pending] = useActionState(saveEvent, initialFormState);
  const [photo, setPhoto] = useState<PhotoChoice>({ blob: null, removeExisting: false, busy: false });
  const [clientId] = useState(() => randomId());
  const [volume, setVolume] = useState(str((initial ?? prefill)?.data.volume_ml) ?? (type === "bottle" ? "120" : ""));
  const [medName, setMedName] = useState(String((initial ?? prefill)?.data.name ?? ""));
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const e = state.fieldErrors ?? {};
  const d = initial?.data ?? prefill?.data ?? {};

  useEffect(() => {
    if (state.status === "success") {
      toast.success(state.message);
      onDone();
    } else if (state.status === "error") {
      // Sur téléphone, le message peut être hors de l'écran (haut de la fenêtre) : on y remonte.
      const target = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]');
      target?.scrollIntoView({ block: "center", behavior: "smooth" });
      if (target?.matches("input, select, textarea")) target.focus({ preventScroll: true });
    }
  }, [state, onDone]);

  return (
    <form
      ref={formRef}
      action={(fd) => {
        if (photo.blob) fd.set("photo", photo.blob, photo.blob.type === "image/jpeg" ? "couche.jpg" : "couche");
        else if (photo.removeExisting) fd.set("remove_photo", "1");
        action(fd);
      }}
      className="grid gap-4"
      noValidate
    >
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="baby_id" value={babyId} />
      {initial ? <input type="hidden" name="id" value={initial.id} /> : <input type="hidden" name="client_id" value={clientId} />}
      <FormMessage status={state.status === "error" ? "error" : "idle"} message={state.status === "error" ? state.message : undefined} />

      <FormField
        name="started_at"
        type="datetime-local"
        label={type === "sleep" ? "Début" : "Heure"}
        required
        defaultValue={initial?.started_at ?? prefill?.started_at ?? defaultStart}
        errors={e.started_at}
      />

      {type === "bottle" && (
        <>
          <BottleFields
            volume={volume}
            onVolume={setVolume}
            milkType={String(d.milk_type ?? "formula")}
            errors={e}
            prises={{ startTime: (initial?.started_at ?? prefill?.started_at ?? defaultStart).slice(11, 16), initial: readPrises(d) }}
          />
          <FormField
            name="duration_min"
            label="Durée (min, facultatif)"
            inputMode="numeric"
            hint="Le temps qu'a duré le biberon, si vous le connaissez."
            defaultValue={minutesBetween(initial?.started_at ?? prefill?.started_at, initial?.ended_at ?? prefill?.ended_at)}
            errors={e.duration_min}
          />
        </>
      )}

      {type === "breastfeeding" && (
        <div className="grid grid-cols-2 gap-3">
          <FormField name="left_min" label="Sein gauche (min)" inputMode="numeric" defaultValue={str(d.left_min) ?? "0"} errors={e.left_min} />
          <FormField name="right_min" label="Sein droit (min)" inputMode="numeric" defaultValue={str(d.right_min) ?? "0"} errors={e.right_min} />
        </div>
      )}

      {type === "pumping" && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <FormField name="volume_ml" label="Quantité (ml)" inputMode="numeric" defaultValue={str(d.volume_ml)} errors={e.volume_ml} />
            <FormField name="duration_min" label="Durée (min)" inputMode="numeric" defaultValue={str(d.duration_min) ?? "15"} errors={e.duration_min} />
          </div>
          <Choice name="side" legend="Côté" options={PUMP_SIDES} defaultValue={String(d.side ?? "both")} errors={e.side} />
        </>
      )}

      {type === "sleep" && (
        <>
          <FormField name="ended_at" type="datetime-local" label="Fin" required defaultValue={initial?.ended_at ?? prefill?.ended_at ?? defaultStart} errors={e.ended_at} />
          <Choice name="kind" legend="Type" options={SLEEP_KINDS} defaultValue={String(d.kind ?? "nap")} errors={e.kind} />
        </>
      )}

      {type === "diaper" && (
        <>
          <Choice name="kind" legend="Contenu" options={DIAPER_KINDS} defaultValue={d.kind as string | undefined} errors={e.kind} />
          <DiaperPhotoField eventId={initial?.id} hasExisting={Boolean(initial?.hasPhoto)} allowed={photoAllowed} errors={e.photo} onChange={setPhoto} />
        </>
      )}

      {type === "temperature" && (
        <FormField name="celsius" label="Température (°C)" inputMode="decimal" placeholder="37,2" defaultValue={str(d.celsius)} errors={e.celsius} />
      )}

      {type === "solid_food" && <FormField name="food" label="Aliment" maxLength={80} placeholder="Purée de carotte" defaultValue={str(d.food)} errors={e.food} />}

      {type === "medication" && (
        <div className="grid gap-2">
          <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
            <FormField name="name" label="Médicament" maxLength={80} value={medName} onChange={(ev) => setMedName(ev.target.value)} errors={e.name} />
            <FormField name="dose" label="Dose (facultatif)" maxLength={40} defaultValue={str(d.dose)} errors={e.dose} />
          </div>
          <MedicationNameChips onPick={setMedName} />
        </div>
      )}

      {type === "note" ? (
        <div className="grid gap-1.5">
          <label htmlFor={`${uid}-text`} className="text-sm font-medium">
            Note
          </label>
          <textarea
            id={`${uid}-text`}
            name="text"
            rows={4}
            maxLength={1000}
            defaultValue={str(d.text)}
            aria-invalid={e.text ? true : undefined}
            className="rounded-full border bg-white/80 px-3 py-2 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
          />
          {e.text && <p className="text-xs font-medium text-destructive">{e.text[0]}</p>}
        </div>
      ) : (
        <FormField name="comment" label="Commentaire (facultatif)" maxLength={500} defaultValue={str(d.comment)} errors={e.comment} />
      )}

      <Button type="submit" size="lg" disabled={pending || photo.busy} className="w-full">
        {pending ? (photo.blob ? "Envoi de la photo…" : "Enregistrement…") : initial ? "Enregistrer les modifications" : "Enregistrer"}
      </Button>
    </form>
  );
}
