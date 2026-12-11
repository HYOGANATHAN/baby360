"use client";

import { useCallback, useState, useTransition } from "react";
import { PencilIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { deleteEvent } from "@/app/(app)/suivi/actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { formatTime, toParisInputValue } from "@/lib/time";
import { type BabyEventLike, EVENT_META, summarizeEvent } from "@/lib/tracking/events";
import { EventForm } from "./event-form";
import { EventIcon } from "./event-icon";

export type TimelineItem = BabyEventLike & { id: string; author?: string | null };

/** Historique d'une journée : chaque activité peut être modifiée ou supprimée. */
export function Timeline({ events, babyId, emptyLabel }: { events: TimelineItem[]; babyId: string; emptyLabel: string }) {
  const [editing, setEditing] = useState<TimelineItem | null>(null);
  const [pending, startTransition] = useTransition();
  const close = useCallback(() => setEditing(null), []);

  function remove(event: TimelineItem) {
    const label = `${EVENT_META[event.type].label} de ${formatTime(new Date(event.started_at))}`;
    if (!window.confirm(`Supprimer « ${label} » ? Cette action est définitive.`)) return;
    const fd = new FormData();
    fd.set("id", event.id);
    startTransition(async () => {
      const { ok } = await deleteEvent(fd);
      if (ok) toast(`${label} supprimé${EVENT_META[event.type].feminine ? "e" : ""}.`);
      else toast.error("La suppression n'a pas abouti.");
    });
  }

  if (events.length === 0) {
    return <p className="rounded-2xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">{emptyLabel}</p>;
  }

  return (
    <>
      <ol className="grid gap-2" aria-label="Activités">
        {events.map((event) => (
          <li key={event.id} className="flex items-center gap-3 rounded-[28px] glass ring-1 ring-white/70 p-3">
            <EventIcon type={event.type} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">
                <time dateTime={event.started_at} className="mr-2 tabular-nums text-muted-foreground">
                  {formatTime(new Date(event.started_at))}
                </time>
                {EVENT_META[event.type].label}
              </p>
              <p className="truncate text-sm text-muted-foreground">
                {summarizeEvent(event)}
                {event.data.comment ? ` · ${event.data.comment}` : ""}
                {event.author ? ` · par ${event.author}` : ""}
              </p>
            </div>
            {event.ended_at !== null || (event.type !== "sleep" && event.type !== "breastfeeding") ? (
              <Button type="button" variant="ghost" size="icon" onClick={() => setEditing(event)} aria-label={`Modifier : ${EVENT_META[event.type].label} de ${formatTime(new Date(event.started_at))}`}>
                <PencilIcon />
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={pending}
              onClick={() => remove(event)}
              aria-label={`Supprimer : ${EVENT_META[event.type].label} de ${formatTime(new Date(event.started_at))}`}
            >
              <Trash2Icon />
            </Button>
          </li>
        ))}
      </ol>
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} title={editing ? `Modifier : ${EVENT_META[editing.type].label}` : ""}>
        {editing && (
          <EventForm
            type={editing.type}
            babyId={babyId}
            defaultStart={toParisInputValue(new Date(editing.started_at))}
            initial={{
              id: editing.id,
              started_at: toParisInputValue(new Date(editing.started_at)),
              ended_at: editing.ended_at ? toParisInputValue(new Date(editing.ended_at)) : undefined,
              data: editing.data,
            }}
            onDone={close}
          />
        )}
      </Dialog>
    </>
  );
}
