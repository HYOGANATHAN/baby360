"use client";

import { useCallback, useState } from "react";
import { RulerIcon } from "lucide-react";
import { GrowthForm } from "@/components/growth/growth-form";
import { Dialog } from "@/components/ui/dialog";
import { toParisInputValue } from "@/lib/time";
import { EVENT_META, EVENT_TYPES, type EventType } from "@/lib/tracking/events";
import { TreatmentPanel } from "@/components/health/treatment-panel";
import { MedicationShortcuts } from "@/components/health/medication-shortcuts";
import type { GivenDose, MedicationShortcut, Treatment } from "@/lib/health/treatments";
import type { VoiceDraft } from "@/lib/voice/parse";
import { EventForm } from "./event-form";
import { EventIcon } from "./event-icon";
import { VoiceEntry } from "./voice-entry";

/** Saisie rapide : un bouton par activité, une fenêtre avec les seuls champs utiles (saisie à la main, sans chronomètre). */
export function QuickAdd({
  babyId,
  types = EVENT_TYPES,
  compact = false,
  photoAllowed = true,
  withMeasure = false,
  treatments = [],
  givenDoses = [],
  medShortcuts = [],
}: {
  babyId: string;
  types?: readonly EventType[];
  compact?: boolean;
  photoAllowed?: boolean;
  /** Tuile « Mesure » (poids, taille, crâne) en fin de grille. */
  withMeasure?: boolean;
  /** Fenêtre Médicament : traitements en cours et prises notées aujourd'hui. */
  treatments?: Treatment[];
  givenDoses?: GivenDose[];
  /** Accueil : médicaments en cours, « Donné » en un clic. */
  medShortcuts?: MedicationShortcut[];
}) {
  const [measuring, setMeasuring] = useState(false);
  const closeMeasure = useCallback(() => setMeasuring(false), []);
  const [open, setOpen] = useState<{ type: EventType; start: string; voice?: VoiceDraft } | null>(null);
  const close = useCallback(() => setOpen(null), []);

  return (
    <>
      <div className={compact ? "grid grid-cols-4 gap-2 sm:grid-cols-5" : "grid grid-cols-3 gap-2.5 sm:grid-cols-5"}>
        {types.map((type) => (
          <button
            key={type}
            type="button"
            onClick={() => setOpen({ type, start: toParisInputValue(new Date()) })}
            className="flex min-h-22 flex-col items-center justify-center gap-1.5 rounded-[28px] glass ring-1 ring-white/70 p-2 text-center text-xs font-semibold shadow-xs transition hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <EventIcon type={type} />
            {EVENT_META[type].label}
          </button>
        ))}
        {withMeasure && (
          <button
            type="button"
            onClick={() => setMeasuring(true)}
            className="flex min-h-22 flex-col items-center justify-center gap-1.5 rounded-[28px] glass ring-1 ring-white/70 p-2 text-center text-xs font-semibold shadow-xs transition hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sage-soft text-sage-strong" aria-hidden>
              <RulerIcon className="size-5" />
            </span>
            Mesure
          </button>
        )}
      </div>
      <MedicationShortcuts items={medShortcuts} />
      <div className="mt-3">
        <VoiceEntry babyId={babyId} onDraft={(draft) => setOpen({ type: draft.type, start: draft.started_at, voice: draft })} />
      </div>

      <Dialog open={measuring} onOpenChange={(next) => !next && setMeasuring(false)} title="Mesure" description="Poids, taille ou périmètre crânien : ils s'ajoutent aux courbes de croissance.">
        {measuring && <GrowthForm babyId={babyId} todayKey={toParisInputValue(new Date()).slice(0, 10)} onDone={closeMeasure} />}
      </Dialog>

      <Dialog
        open={open !== null}
        onOpenChange={(next) => !next && setOpen(null)}
        title={open ? EVENT_META[open.type].label : ""}
        description={open?.type === "medication" && !open.voice ? "Traitement sur plusieurs jours, ou prise ponctuelle." : undefined}
      >
        {open && (
          <div className="grid gap-5">
            {open.voice && (
              <p className="rounded-xl bg-sage-soft px-3 py-2.5 text-sm" role="status">
                J&apos;ai compris : <strong>{open.voice.summary}</strong>. Vérifiez, complétez si besoin, puis enregistrez.
              </p>
            )}
            {open.type === "medication" && !open.voice ? (
              <TreatmentPanel babyId={babyId} treatments={treatments} given={givenDoses} photoAllowed={photoAllowed}>
                <EventForm key={open.start + open.type} type={open.type} babyId={babyId} defaultStart={open.start} onDone={close} photoAllowed={photoAllowed} />
              </TreatmentPanel>
            ) : (
              <EventForm
                key={open.start + open.type + (open.voice?.summary ?? "")}
                type={open.type}
                babyId={babyId}
                defaultStart={open.start}
                onDone={close}
                photoAllowed={photoAllowed}
                prefill={open.voice}
              />
            )}
          </div>
        )}
      </Dialog>
    </>
  );
}
