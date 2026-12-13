"use client";

import { useCallback, useState, useTransition } from "react";
import { RulerIcon, TimerIcon } from "lucide-react";
import { GrowthForm } from "@/components/growth/growth-form";
import { toast } from "sonner";
import { startTimer } from "@/app/(app)/suivi/actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { toParisInputValue } from "@/lib/time";
import { EVENT_META, EVENT_TYPES, type EventType, isTimerType } from "@/lib/tracking/events";
import type { VoiceDraft } from "@/lib/voice/parse";
import { EventForm } from "./event-form";
import { EventIcon } from "./event-icon";
import { VoiceEntry } from "./voice-entry";

const STARTED: Partial<Record<EventType, string>> = {
  sleep: "Chronomètre de sommeil lancé.",
  breastfeeding: "Chronomètre de tétée lancé.",
  bottle: "Chronomètre de biberon lancé : arrêtez-le à la fin pour noter la quantité.",
};

/** Saisie rapide : un bouton par activité, une fenêtre avec les seuls champs utiles. */
export function QuickAdd({
  babyId,
  runningTypes,
  types = EVENT_TYPES,
  compact = false,
  photoAllowed = true,
  withMeasure = false,
}: {
  babyId: string;
  runningTypes: EventType[];
  types?: readonly EventType[];
  compact?: boolean;
  photoAllowed?: boolean;
  /** Tuile « Mesure » (poids, taille, crâne) en fin de grille. */
  withMeasure?: boolean;
}) {
  const [measuring, setMeasuring] = useState(false);
  const closeMeasure = useCallback(() => setMeasuring(false), []);
  const [open, setOpen] = useState<{ type: EventType; start: string; voice?: VoiceDraft } | null>(null);
  // Chronomètre proposé seulement si la phrase ne donne pas déjà la période.
  const voiceComplete =
    open?.voice !== undefined && (open.voice.ended_at !== undefined || Number(open.voice.data.left_min ?? 0) + Number(open.voice.data.right_min ?? 0) > 0);
  const [pending, startTransition] = useTransition();
  const close = useCallback(() => setOpen(null), []);

  function launchTimer(type: EventType, kind?: string) {
    const fd = new FormData();
    fd.set("baby_id", babyId);
    fd.set("type", type);
    if (kind) fd.set("kind", kind);
    startTransition(async () => {
      const result = await startTimer(fd);
      if (result.ok) {
        toast.success(STARTED[type] ?? "Chronomètre lancé.");
        setOpen(null);
      } else toast.error(result.message ?? "Le chronomètre n'a pas démarré.");
    });
  }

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
        description={
          open && isTimerType(open.type) && !voiceComplete
            ? open.type === "bottle"
              ? "Lancez le chronomètre au début du biberon, ou saisissez un biberon déjà donné."
              : "Lancez le chronomètre ou saisissez une période passée."
            : undefined
        }
      >
        {open && (
          <div className="grid gap-5">
            {open.voice && (
              <p className="rounded-xl bg-sage-soft px-3 py-2.5 text-sm" role="status">
                J&apos;ai compris : <strong>{open.voice.summary}</strong>. Vérifiez, complétez si besoin, puis enregistrez.
              </p>
            )}
            {isTimerType(open.type) &&
              !voiceComplete &&
              (runningTypes.includes(open.type) ? (
                <p className="rounded-xl bg-warn-soft px-3 py-2.5 text-sm font-medium text-warn">
                  Un chronomètre est déjà en cours : arrêtez-le depuis le bandeau du suivi.
                </p>
              ) : (
                <div className="grid gap-2 rounded-2xl bg-muted p-3">
                  {open.type === "sleep" ? (
                    <div className="grid grid-cols-2 gap-2">
                      <Button type="button" size="lg" disabled={pending} onClick={() => launchTimer("sleep", "nap")}>
                        <TimerIcon /> Sieste
                      </Button>
                      <Button type="button" size="lg" disabled={pending} onClick={() => launchTimer("sleep", "night")}>
                        <TimerIcon /> Nuit
                      </Button>
                    </div>
                  ) : (
                    <Button type="button" size="lg" disabled={pending} onClick={() => launchTimer(open.type)}>
                      <TimerIcon /> Démarrer le chronomètre
                    </Button>
                  )}
                  <p className="text-center text-xs text-muted-foreground">
                    {open.type === "bottle" ? "ou saisie d'un biberon déjà donné :" : "ou saisie d'une période passée :"}
                  </p>
                </div>
              ))}
            <EventForm
              key={open.start + open.type + (open.voice?.summary ?? "")}
              type={open.type}
              babyId={babyId}
              defaultStart={open.start}
              onDone={close}
              photoAllowed={photoAllowed}
              prefill={open.voice}
            />
          </div>
        )}
      </Dialog>
    </>
  );
}
