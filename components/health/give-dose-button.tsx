"use client";

import { CheckIcon } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { giveTreatmentDose } from "@/app/(app)/suivi/treatment-actions";
import { Button } from "@/components/ui/button";

/** « Donné » : note la prise d'un traitement (matin, midi ou soir), à l'heure actuelle, en un clic. */
export function GiveDoseButton({ treatmentId, slot, label, className }: { treatmentId: string; slot: string; label: string; className?: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      size="sm"
      disabled={pending}
      className={className}
      aria-label={`Donné : ${label}`}
      onClick={() =>
        start(async () => {
          const result = await giveTreatmentDose(treatmentId, slot);
          if (result.ok) toast.success(result.message);
          else toast.error(result.message);
        })
      }
    >
      <CheckIcon aria-hidden /> {pending ? "…" : "Donné"}
    </Button>
  );
}
