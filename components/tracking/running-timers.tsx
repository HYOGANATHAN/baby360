"use client";

import { useActionState, useState, useTransition } from "react";
import { useClock } from "@/lib/use-clock";
import { PlusIcon, SquareIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { addBottlePrise, deleteEvent, stopTimer } from "@/app/(app)/suivi/actions";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { formatTime } from "@/lib/time";
import { EVENT_META, MILK_TYPES, SLEEP_KINDS, type EventType } from "@/lib/tracking/events";
import { type Prise, describePrises, prisesTotal } from "@/lib/tracking/prises";
import { type FormState, initialFormState } from "@/lib/validation/form-state";
import { EventIcon } from "./event-icon";
import { BottleFields, Choice } from "./event-form";

export type RunningTimer = { id: string; type: EventType; started_at: string; kind?: string; prises?: Prise[] };

const PRISE_PRESETS = [30, 60, 90, 120];
const ordinalPrise = (n: number) => (n === 1 ? "1re" : `${n}e`);

/** Prise notée pendant le biberon : quantité bue à ce moment-là. */
function PriseForm({ timer, onDone }: { timer: RunningTimer; onDone: () => void }) {
  // Message et fermeture dès la réponse : la page peut se mettre à jour au même moment.
  const [state, action, pending] = useActionState(async (prev: FormState, fd: FormData) => {
    const result = await addBottlePrise(prev, fd);
    if (result.status === "success") {
      toast.success(result.message);
      onDone();
    }
    return result;
  }, initialFormState);
  const [ml, setMl] = useState("");
  const count = (timer.prises?.length ?? 0) + 1;
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="id" value={timer.id} />
      <FormMessage status={state.status === "error" ? "error" : "idle"} message={state.status === "error" ? state.message : undefined} />
      <p className="text-sm text-muted-foreground">
        {ordinalPrise(count)} prise, notée à l&apos;heure actuelle. Le chronomètre continue : arrêtez-le quand le biberon est fini.
      </p>
      <div className="grid gap-1.5">
        <FormField name="ml" label="Quantité bue (ml)" inputMode="numeric" required value={ml} onChange={(ev) => setMl(ev.target.value)} />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Quantités rapides">
          {PRISE_PRESETS.map((v) => (
            <Button key={v} type="button" size="sm" variant={ml === String(v) ? "default" : "outline"} onClick={() => setMl(String(v))}>
              {v} ml
            </Button>
          ))}
        </div>
      </div>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Enregistrement…" : "Noter la prise"}
      </Button>
    </form>
  );
}


const pad = (n: number) => String(n).padStart(2, "0");
function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  return h > 0 ? `${h}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}` : `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
}

function StopForm({ timer, elapsedMin, onDone }: { timer: RunningTimer; elapsedMin: number; onDone: () => void }) {
  // Message et fermeture dès la réponse : le bandeau disparaît quand la page se met à jour,
  // un effet après rendu pourrait ne jamais s'exécuter.
  const [state, action, pending] = useActionState(async (prev: FormState, fd: FormData) => {
    const result = await stopTimer(prev, fd);
    if (result.status === "success") {
      toast.success(result.message);
      onDone();
    }
    return result;
  }, initialFormState);
  const noted = timer.prises ?? [];
  const [volume, setVolume] = useState(noted.length ? "" : "120");
  const total = Math.max(1, Math.round(elapsedMin));
  if (timer.type === "bottle") {
    const drunk = prisesTotal(noted);
    const last = Number(volume.replace(",", ".")) || 0;
    return (
      <form action={action} className="grid gap-4">
        <input type="hidden" name="id" value={timer.id} />
        <FormMessage status={state.status === "error" ? "error" : "idle"} message={state.status === "error" ? state.message : undefined} />
        <p className="text-sm text-muted-foreground">
          Commencé à {formatTime(new Date(timer.started_at))}, environ {total} min. Indiquez ce que bébé a bu.
        </p>
        {noted.length > 0 ? (
          <>
            <div className="rounded-xl bg-muted px-3 py-2.5 text-sm">
              <p className="font-medium">Prises notées : {describePrises(noted)}</p>
              <p className="text-muted-foreground">
                Total : <strong>{drunk + last} ml</strong>
                {last ? " avec la dernière prise" : ""}
              </p>
            </div>
            <div className="grid gap-1.5">
              <FormField
                name="volume_ml"
                label="Dernière prise (ml, facultatif)"
                inputMode="numeric"
                hint="Laissez vide si bébé n'a rien bu depuis la dernière prise notée."
                value={volume}
                onChange={(ev) => setVolume(ev.target.value)}
              />
              <div className="flex flex-wrap gap-2" role="group" aria-label="Quantités rapides">
                {PRISE_PRESETS.map((v) => (
                  <Button key={v} type="button" size="sm" variant={volume === String(v) ? "default" : "outline"} onClick={() => setVolume(String(v))}>
                    {v} ml
                  </Button>
                ))}
              </div>
            </div>
            <Choice name="milk_type" legend="Lait" options={MILK_TYPES} defaultValue="formula" />
          </>
        ) : (
          <BottleFields volume={volume} onVolume={setVolume} />
        )}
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
  const [noting, setNoting] = useState<RunningTimer | null>(null);
  const [pending, startTransition] = useTransition();
  // Une fenêtre ouverte reste affichée jusqu'à sa fermeture, même si le chronomètre vient de s'arrêter.
  if (timers.length === 0 && !stopping && !noting) return null;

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
          <div key={timer.id} className="grid gap-2 rounded-2xl border-2 border-sage bg-sage-soft p-3">
            <div className="flex items-center gap-3">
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
            {timer.type === "bottle" && (
              <div className="flex flex-wrap items-center gap-2 pl-13">
                <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => setNoting(timer)}>
                  <PlusIcon /> Noter une prise
                </Button>
                <span className="text-xs text-muted-foreground">
                  {timer.prises?.length
                    ? `${prisesTotal(timer.prises)} ml bu · ${describePrises(timer.prises)}`
                    : "Bu en plusieurs fois ? Notez chaque prise."}
                </span>
              </div>
            )}
          </div>
        );
      })}
      <Dialog open={noting !== null} onOpenChange={(o) => !o && setNoting(null)} title="Noter une prise">
        {noting && <PriseForm timer={noting} onDone={() => setNoting(null)} />}
      </Dialog>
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
