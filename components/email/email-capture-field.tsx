"use client";

import { ClipboardPasteIcon, QrCodeIcon } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { findEmail } from "@/lib/care/contacts";
import { readQrCode } from "./read-qr";

/**
 * Champ e-mail qu'on peut remplir sans taper : photo d'un QR code (lu sur
 * l'appareil, rien n'est envoyé) ou texte copié (lecture du texte d'une photo par
 * le téléphone : Live Text sur iPhone, Google Lens sur Android).
 */
export function EmailCaptureField({
  id,
  name,
  label,
  defaultValue = "",
  errors,
  value: controlled,
  onValueChange,
}: {
  id: string;
  name?: string;
  label: string;
  defaultValue?: string;
  errors?: string[];
  value?: string;
  onValueChange?: (v: string) => void;
}) {
  const [own, setOwn] = useState(defaultValue);
  const value = controlled ?? own;
  const set = (v: string) => {
    setOwn(v);
    onValueChange?.(v);
  };
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const photo = useRef<HTMLInputElement>(null);
  const noteId = useId();
  const errorId = errors?.length ? `${id}-erreur` : undefined;

  const found = (text: string | null, where: string) => {
    const email = text ? findEmail(text) : null;
    if (email) {
      set(email);
      setNote({ tone: "ok", text: `Adresse lue ${where} : vérifiez-la avant d'envoyer.` });
    } else {
      setNote({ tone: "error", text: text ? `Pas d'adresse e-mail ${where}.` : "Aucun QR code lisible sur la photo. Rapprochez-vous et réessayez." });
    }
  };

  const onPhoto = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setNote(null);
    try {
      found(await readQrCode(file), "dans le QR code");
    } catch {
      setNote({ tone: "error", text: "La photo n'a pas pu être lue." });
    } finally {
      setBusy(false);
      if (photo.current) photo.current.value = "";
    }
  };

  const paste = async () => {
    try {
      found(await navigator.clipboard.readText(), "dans le texte copié");
    } catch {
      setNote({ tone: "error", text: "Le presse-papiers n'est pas accessible : collez l'adresse dans le champ." });
    }
  };

  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={name}
        type="email"
        inputMode="email"
        autoComplete="off"
        value={value}
        onChange={(e) => set(e.target.value)}
        aria-invalid={errors?.length ? true : undefined}
        aria-describedby={[noteId, errorId].filter(Boolean).join(" ") || undefined}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => photo.current?.click()}>
          <QrCodeIcon aria-hidden /> {busy ? "Lecture…" : "Photo d'un QR code"}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={paste}>
          <ClipboardPasteIcon aria-hidden /> Coller
        </Button>
        <input
          ref={photo}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          tabIndex={-1}
          aria-label="Photo d'un QR code contenant l'adresse e-mail"
          onChange={(e) => onPhoto(e.target.files?.[0])}
        />
      </div>
      <p id={noteId} role="status" className={note?.tone === "error" ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
        {note?.text ?? "Carte de visite ou ordonnance : faites lire le texte par votre téléphone, copiez l'adresse, puis « Coller »."}
      </p>
      {errors?.length ? (
        <p id={errorId} className="text-sm text-destructive">
          {errors[0]}
        </p>
      ) : null}
    </div>
  );
}
