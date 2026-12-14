"use client";

import { MailIcon, PaperclipIcon, SendIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { CONTACT_KINDS, type ContactKind, EMAIL_PATTERN } from "@/lib/care/contacts";
import { REPORT_DAYS } from "@/lib/report/tracking-report";
import { SHARE_LINK_DAYS, mailtoHref, shareBody } from "@/lib/share";
import { type ShareLink, shareDocumentLink, shareReportLink } from "@/app/(app)/sante/share-actions";
import { EmailCaptureField } from "./email-capture-field";

export type EmailContact = { id: string; name: string; email: string; kind: ContactKind };
type Target = { type: "report"; babyId: string; babyName: string } | { type: "document"; id: string; title: string; mutuelle: boolean };

const FILE_URL = (t: Target, days: string) =>
  t.type === "report" ? `/statistiques/rapport?bebe=${t.babyId}&jours=${days}` : `/sante/documents/${t.id}?telecharger=1`;

/**
 * Envoi par e-mail depuis la messagerie de l'utilisateur : destinataire choisi
 * dans « Mes soignants » ou lu sur un QR code, puis messagerie ouverte avec un
 * lien valable 7 jours ; ou fichier joint par le partage du téléphone.
 */
export function SendByEmailButton({
  target,
  contacts,
  suggested,
  label = "Envoyer par e-mail",
  size = "default",
}: {
  target: Target;
  contacts: EmailContact[];
  suggested: ContactKind;
  label?: string;
  size?: "default" | "sm";
}) {
  const [open, setOpen] = useState(false);
  const ordered = [...contacts].sort((a, b) => Number(b.kind === suggested) - Number(a.kind === suggested));
  const [to, setTo] = useState("");
  const [days, setDays] = useState("7");
  const [pending, startTransition] = useTransition();
  const valid = EMAIL_PATTERN.test(to.trim());
  const what = target.type === "report" ? `le rapport de suivi de ${target.babyName}` : target.mutuelle ? "la carte mutuelle" : `« ${target.title} »`;
  const subject =
    target.type === "report" ? `Rapport de suivi de ${target.babyName} (${days} derniers jours)` : target.mutuelle ? "Carte mutuelle" : target.title;
  const canAttach = typeof navigator !== "undefined" && typeof navigator.canShare === "function";

  const openMail = () =>
    startTransition(async () => {
      const link: ShareLink = target.type === "report" ? await shareReportLink(target.babyId, days) : await shareDocumentLink(target.id);
      if (!link.ok) {
        toast.error(link.message);
        return;
      }
      const intro = target.type === "report" ? `Voici ${what} (PDF) :` : `Voici ${what} :`;
      // Lien cliqué plutôt que window.location : plus fiable sur iPhone, et sans quitter la page
      const a = document.createElement("a");
      a.href = mailtoHref({ to: to.trim(), subject, body: shareBody(intro, link.url, link.expiresAt) });
      a.click();
      setOpen(false);
    });

  const attach = () =>
    startTransition(async () => {
      try {
        const res = await fetch(FILE_URL(target, days));
        if (!res.ok) throw new Error();
        const blob = await res.blob();
        const ext = blob.type === "application/pdf" ? "pdf" : (blob.type.split("/")[1] ?? "jpg");
        const file = new File([blob], `${subject.replace(/[^\p{L}\p{N} _-]/gu, "")}.${ext}`, { type: blob.type });
        if (!navigator.canShare({ files: [file] })) throw new Error("partage");
        await navigator.clipboard?.writeText(to.trim()).catch(() => undefined);
        await navigator.share({ files: [file], title: subject, text: `Bonjour,\n\nVoici ${what}.\n\nBien cordialement,` });
        toast.success("Adresse copiée : collez-la dans « À » de votre messagerie.");
        setOpen(false);
      } catch (e) {
        if (e instanceof Error && e.name === "AbortError") return;
        toast.error("Le partage de fichier n'est pas possible ici : utilisez « Ouvrir ma messagerie ».");
      }
    });

  const selectId = `envoi-jours-${target.type === "report" ? target.babyId : target.id}`;
  return (
    <>
      <Button type="button" variant="outline" size={size} onClick={() => setOpen(true)}>
        <MailIcon aria-hidden /> {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title={`Envoyer ${what}`} description={`Depuis votre messagerie. Le lien vers le fichier est valable ${SHARE_LINK_DAYS} jours : toute personne qui le reçoit peut l'ouvrir.`}>
        <div className="grid gap-4">
          {ordered.length > 0 && (
            <div className="grid gap-1.5">
              <span className="text-sm font-medium">Mes soignants</span>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Choisir un destinataire">
                {ordered.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setTo(c.email)}
                    aria-pressed={to === c.email}
                    className="rounded-full border bg-white/80 px-3 py-1.5 text-sm hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/10"
                  >
                    {c.name} <span className="text-muted-foreground">· {CONTACT_KINDS[c.kind]}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <EmailCaptureField id={`${selectId}-a`} label="Adresse e-mail du destinataire" value={to} onValueChange={setTo} />
          {target.type === "report" && (
            <div className="grid gap-1.5">
              <Label htmlFor={selectId}>Période</Label>
              <select
                id={selectId}
                value={days}
                onChange={(e) => setDays(e.target.value)}
                className="h-11 rounded-xl border border-input bg-white/85 px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {REPORT_DAYS.map((n) => (
                  <option key={n} value={n}>
                    {n} derniers jours
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={openMail} disabled={!valid || pending}>
              <SendIcon aria-hidden /> {pending ? "Préparation…" : "Ouvrir ma messagerie"}
            </Button>
            {canAttach && (
              <Button type="button" variant="outline" onClick={attach} disabled={!valid || pending}>
                <PaperclipIcon aria-hidden /> Joindre le fichier
              </Button>
            )}
          </div>
          {!valid && to.trim() !== "" && <p className="text-sm text-destructive">Adresse e-mail invalide.</p>}
        </div>
      </Dialog>
    </>
  );
}
