"use client";

import { useEffect, useRef, useState } from "react";
import { CameraIcon, ImageIcon, Loader2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TRIAL_LOCKED } from "@/lib/auth/trial";
import { shrinkImage } from "@/lib/shrink-image";

export type PhotoChoice = { blob: Blob | null; removeExisting: boolean; busy: boolean };

/**
 * Photo facultative (couche, médicament) : prise avec l'appareil photo du
 * téléphone ou choisie dans la galerie, réduite avant l'envoi, avec aperçu.
 */
export function DiaperPhotoField({
  eventId,
  hasExisting,
  allowed,
  errors,
  onChange,
  legend = "Photo (facultatif)",
  subject = "de la couche",
  existingSrc,
}: {
  eventId?: string;
  hasExisting: boolean;
  allowed: boolean;
  errors?: string[];
  onChange: (choice: PhotoChoice) => void;
  legend?: string;
  /** Complète « Aperçu de la photo … ». */
  subject?: string;
  /** Adresse de la photo déjà enregistrée (par défaut : celle de l'activité). */
  existingSrc?: string;
}) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removeExisting, setRemoveExisting] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  async function pick(input: HTMLInputElement | null) {
    const file = input?.files?.[0];
    if (input) input.value = ""; // permet de reprendre la même photo
    if (!file) return;
    setBusy(true);
    onChange({ blob: null, removeExisting, busy: true });
    const blob = await shrinkImage(file);
    setPreview(URL.createObjectURL(blob));
    setBusy(false);
    onChange({ blob, removeExisting, busy: false });
  }

  function clear() {
    setPreview(null);
    const remove = hasExisting;
    setRemoveExisting(remove);
    onChange({ blob: null, removeExisting: remove, busy: false });
  }

  const existing = existingSrc ?? (eventId ? `/suivi/photo/${eventId}` : null);
  const shown = preview ?? (hasExisting && !removeExisting ? existing : null);

  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      {!allowed ? (
        <p className="text-sm text-muted-foreground">{TRIAL_LOCKED.upload}</p>
      ) : (
        <>
          {shown && (
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={shown} alt={`Aperçu de la photo ${subject}`} className="size-20 rounded-2xl object-cover ring-1 ring-black/5" />
              <Button type="button" variant="outline" size="sm" onClick={clear}>
                Retirer la photo
              </Button>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => cameraRef.current?.click()}>
              {busy ? <Loader2Icon className="animate-spin" aria-hidden /> : <CameraIcon aria-hidden />}
              {shown ? "Reprendre une photo" : "Prendre une photo"}
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => galleryRef.current?.click()}>
              <ImageIcon aria-hidden /> Galerie
            </Button>
          </div>
          {busy && (
            <p className="text-xs text-muted-foreground" role="status">
              Préparation de la photo…
            </p>
          )}
          {/* Champs fichiers cachés : ouverts par les boutons ci-dessus. */}
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => pick(e.currentTarget)} />
          <input ref={galleryRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => pick(e.currentTarget)} />
          {errors?.length ? (
            <p className="text-xs font-medium text-destructive" role="alert">
              {errors[0]}
            </p>
          ) : null}
        </>
      )}
    </fieldset>
  );
}
