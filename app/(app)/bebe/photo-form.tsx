"use client";

import { ImageUpIcon } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { errorMessage, useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { removeBabyPhoto, uploadBabyPhoto } from "./actions";

export function BabyPhotoForm({ babyId, firstName, hasPhoto }: { babyId: string; firstName: string; hasPhoto: boolean }) {
  const f = useActionForm(uploadBabyPhoto);
  const [pending, startTransition] = useTransition();
  const remove = () => {
    if (!window.confirm(`Retirer la photo de ${firstName} ?`)) return;
    startTransition(async () => {
      const res = await removeBabyPhoto(babyId);
      if (res.ok) toast.success("Photo retirée.");
      else toast.error("La photo n'a pas pu être retirée.");
    });
  };
  return (
    <form key={f.key} action={f.formAction} className="grid gap-3" noValidate>
      <input type="hidden" name="baby_id" value={babyId} />
      <FormField
        id={`photo-${babyId}`}
        name="photo"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        label={hasPhoto ? "Changer la photo" : "Ajouter une photo"}
        hint="JPG, PNG ou WEBP, 5 Mo au plus. Visible uniquement par votre foyer."
        errors={f.e.photo}
      />
      <FormMessage status={f.state.status === "error" ? "error" : "idle"} message={errorMessage(f.state)} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="outline" disabled={f.pending}>
          <ImageUpIcon aria-hidden /> {f.pending ? "Envoi…" : "Envoyer la photo"}
        </Button>
        {hasPhoto && (
          <Button type="button" variant="ghost" disabled={pending} onClick={remove}>
            Retirer la photo
          </Button>
        )}
      </div>
    </form>
  );
}
