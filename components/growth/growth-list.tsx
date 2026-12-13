"use client";

import { useTransition } from "react";
import { Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { deleteGrowthRecord } from "@/app/(app)/bebe/actions";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/time";

export type GrowthRecordItem = { id: string; day: string; weight_kg: number | null; length_cm: number | null; head_cm: number | null };

const fr = (v: number) => v.toLocaleString("fr-FR", { maximumFractionDigits: 2 });

function describe(r: GrowthRecordItem): string {
  return [
    r.weight_kg !== null ? `${fr(r.weight_kg)} kg` : null,
    r.length_cm !== null ? `${fr(r.length_cm)} cm` : null,
    r.head_cm !== null ? `crâne ${fr(r.head_cm)} cm` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Mesures enregistrées, la plus récente d'abord, avec suppression d'une saisie erronée. */
export function GrowthList({ records }: { records: GrowthRecordItem[] }) {
  const [pending, startTransition] = useTransition();
  if (records.length === 0) return null;

  function remove(r: GrowthRecordItem) {
    if (!window.confirm(`Supprimer la mesure du ${formatDate(r.day)} (${describe(r)}) ?`)) return;
    const fd = new FormData();
    fd.set("id", r.id);
    startTransition(async () => {
      const { ok } = await deleteGrowthRecord(fd);
      if (ok) toast("Mesure supprimée.");
      else toast.error("La mesure n'a pas pu être supprimée.");
    });
  }

  return (
    <div className="grid gap-2">
      <h3 className="text-sm font-semibold">Mesures enregistrées</h3>
      <ul aria-label="Mesures enregistrées" className="grid gap-1">
        {[...records].reverse().map((r) => (
          <li key={r.id} className="flex items-center gap-2 rounded-xl border px-3 py-1.5 text-sm">
            <span className="min-w-0 flex-1">
              <span className="font-medium">{formatDate(r.day)}</span> <span className="text-muted-foreground">· {describe(r)}</span>
            </span>
            <Button type="button" variant="ghost" size="icon" disabled={pending} onClick={() => remove(r)} aria-label={`Supprimer la mesure du ${formatDate(r.day)}`}>
              <Trash2Icon />
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
