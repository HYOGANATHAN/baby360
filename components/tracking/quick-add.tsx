"use client";

import { useCallback, useState, useTransition } from "react";
import { TimerIcon } from "lucide-react";
import { toast } from "sonner";
import { startTimer } from "@/app/(app)/suivi/actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { toParisInputValue } from "@/lib/time";
import { EVENT_META, EVENT_TYPES, type EventType, isTimerType } from "@/lib/tracking/events";
import { EventForm } from "./event-form";
import { EventIcon } from "./event-icon";

/** Saisie rapide : un bouton par activité, une fenêtre avec les seuls champs utiles. */
export function QuickAdd({
  babyId,
  runningTypes,
  types = EVENT_TYPES,
  compact = false,
  photoAllowed = true,
}: {
  babyId: string;
  runningTypes: EventType[];
  types?: readonly EventType[];
  compact?: boolean;
  photoAllowed?: boolean;
}) {
  const [open, setOpen] = useState<{ type: EventType; start: string } | null>(null);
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
        toast.success(type === "sleep" ? "Chronomètre de sommeil lancé." : "Chronomètre de tétée lancé.");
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
      </div>

      <Dialog
        open={open !== null}
        onOpenChange={(next) => !next && setOpen(null)}
        title={open ? EVENT_META[open.type].label : ""}
        description={open && isTimerType(open.type) ? "Lancez le chronomètre ou saisissez une période passée." : undefined}
      >
        {open && (
          <div className="grid gap-5">
            {isTimerType(open.type) &&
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
                    <Button type="button" size="lg" disabled={pending} onClick={() => launchTimer("breastfeeding")}>
                      <TimerIcon /> Démarrer le chronomètre
                    </Button>
                  )}
                  <p className="text-center text-xs text-muted-foreground">ou saisie d&apos;une période passée :</p>
                </div>
              ))}
            <EventForm key={open.start + open.type} type={open.type} babyId={babyId} defaultStart={open.start} onDone={close} photoAllowed={photoAllowed} />
          </div>
        )}
      </Dialog>
    </>
  );
}
