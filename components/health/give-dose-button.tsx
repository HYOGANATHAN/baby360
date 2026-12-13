"use client";

import { CheckIcon } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { giveTreatmentDose } from "@/app/(app)/suivi/treatment-actions";
import { Button } from "@/components/ui/button";

/** « Noter la prise » d'un traitement (matin, midi ou soir), à l'heure actuelle. */
export function GiveDoseButton({ treatmentId, slot, label }: { treatmentId: string; slot: string; label: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      size="sm"
      disabled={pending}
      aria-label={`Noter la prise : ${label}`}
      onClick={() =>
        start(async () => {
          const result = await giveTreatmentDose(treatmentId, slot);
          if (result.ok) toast.success(result.message);
          else toast.error(result.message);
        })
      }
    >
      <CheckIcon aria-hidden /> {pending ? "…" : "Noter la prise"}
    </Button>
  );
}
