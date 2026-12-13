"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { useClock } from "@/lib/use-clock";
import { SquareIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { deleteEvent, stopTimer } from "@/app/(app)/suivi/actions";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { formatTime } from "@/lib/time";
import { EVENT_META, SLEEP_KINDS, type EventType } from "@/lib/tracking/events";
import { initialFormState } from "@/lib/validation/auth";
import { EventIcon } from "./event-icon";
import { BottleFields } from "./event-form";

export type RunningTimer = { id: string; type: EventType; started_at: string; kind?: string };


const pad = (n: number) => String(n).padStart(2, "0");
function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  return h > 0 ? `${h}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}` : `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
}

function StopForm({ timer, elapsedMin, onDone }: { timer: RunningTimer; elapsedMin: number; onDone: () => void }) {
  const [state, action, pending] = useActionState(stopTimer, initialFormState);
  useEffect(() => {
    if (state.status === "success") {
      toast.success(state.message);
      onDone();
    }
  }, [state, onDone]);
  const [volume, setVolume] = useState("120");
  const total = Math.max(1, Math.round(elapsedMin));
  if (timer.type === "bottle") {
    return (
      <form action={action} className="grid gap-4">
        <input type="hidden" name="id" value={timer.id} />
        <FormMessage status={state.status === "error" ? "error" : "idle"} message={state.status === "error" ? state.message : undefined} />
        <p className="text-sm text-muted-foreground">
          Commencé à {formatTime(new Date(timer.started_at))}, environ {total} min. Indiquez ce que bébé a bu.
        </p>
        <BottleFields volume={volume} onVolume={setVolume} />
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Enregistrement…" : "Terminer le biberon"}
        </Button>
      </form>
    );
  }
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="id" value={timer.id} />
      <FormMessage status={state.status === "error" ? "error" : "idle"} message={state.status === "error" ? state.message : undefined} />
      <p className="text-sm text-muted-foreground">Durée totale : environ {total} min. Répartissez-la entre les deux seins.</p>
      <div className="grid grid-cols-2 gap-3">
        <FormField name="left_min" label="Sein gauche (min)" inputMode="numeric" defaultValue={String(total)} />
        <FormField name="right_min" label="Sein droit (min)" inputMode="numeric" defaultValue="0" />
      </div>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Enregistrement…" : "Terminer la tétée"}
      </Button>
    </form>
  );
}

/** Bandeau des chronomètres en cours, visibles par les deux parents. */
export function RunningTimers({ timers }: { timers: RunningTimer[] }) {
  const now = useClock(1000);
  const [stopping, setStopping] = useState<RunningTimer | null>(null);
  const [pending, startTransition] = useTransition();
  if (timers.length === 0) return null;

  function stopSleep(timer: RunningTimer) {
    const fd = new FormData();
    fd.set("id", timer.id);
    startTransition(async () => {
      const result = await stopTimer(initialFormState, fd);
      if (result.status === "success") toast.success(result.message);
      else toast.error(result.message ?? "Le sommeil n'a pas pu être enregistré.");
    });
  }

  function cancel(timer: RunningTimer) {
    if (!window.confirm(`Annuler ce chronomètre (${EVENT_META[timer.type].label.toLowerCase()}) sans l'enregistrer ?`)) return;
    const fd = new FormData();
    fd.set("id", timer.id);
    startTransition(async () => {
      const { ok } = await deleteEvent(fd);
      if (ok) toast("Chronomètre annulé.");
      else toast.error("Le chronomètre n'a pas pu être annulé.");
    });
  }

  return (
    <section aria-label="Chronomètres en cours" className="grid gap-2">
      {timers.map((timer) => {
        const elapsed = now === null ? 0 : now - new Date(timer.started_at).getTime();
        const label =
          timer.type === "sleep" ? SLEEP_KINDS[(timer.kind as keyof typeof SLEEP_KINDS) ?? "nap"] : EVENT_META[timer.type].label;
        return (
          <div key={timer.id} className="flex items-center gap-3 rounded-2xl border-2 border-sage bg-sage-soft p-3">
            <EventIcon type={timer.type} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">
                {label} en cours <span className="font-normal text-muted-foreground">depuis {formatTime(new Date(timer.started_at))}</span>
              </p>
              <p className="font-mono text-2xl font-bold tabular-nums" aria-live="off">
                {now === null ? "--:--" : clock(elapsed)}
              </p>
            </div>
            <Button
              type="button"
              disabled={pending}
              onClick={() => (timer.type === "sleep" ? stopSleep(timer) : setStopping(timer))}
              aria-label={`Arrêter : ${label}`}
            >
              <SquareIcon /> Arrêter
            </Button>
            <Button type="button" variant="ghost" size="icon" disabled={pending} onClick={() => cancel(timer)} aria-label="Annuler le chronomètre">
              <XIcon />
            </Button>
          </div>
        );
      })}
      <Dialog open={stopping !== null} onOpenChange={(o) => !o && setStopping(null)} title={stopping?.type === "bottle" ? "Terminer le biberon" : "Terminer la tétée"}>
        {stopping && (
          <StopForm
            timer={stopping}
            elapsedMin={now === null ? 0 : (now - new Date(stopping.started_at).getTime()) / 60_000}
            onDone={() => setStopping(null)}
          />
        )}
      </Dialog>
    </section>
  );
}
