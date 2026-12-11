"use client";

import { FileUpIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { SelectField, TextareaField } from "@/components/forms/choice-fields";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { errorMessage, useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DOC_TYPES, MEDICAL_KINDS, MEDICAL_STATUS, type MedicalKind } from "@/lib/health";
import type { FormState } from "@/lib/validation/auth";
import { deleteDocument, deleteMedicalRecord, saveMedicalRecord, uploadDocument } from "@/app/(app)/sante/actions";

type Rec = { id: string; kind: string; title: string; details: string | null; occurred_on: string | null; status: string | null };

function useCloseOnSuccess(state: FormState, onDone?: () => void) {
  useEffect(() => {
    if (state.status === "success") onDone?.();
  }, [state, onDone]);
}

const DATE_LABEL: Record<MedicalKind, string> = {
  vaccination: "Date (faite ou prévue)",
  medication: "Date de début",
  allergy: "Constatée le",
  note: "Date",
};

function RecordForm({ kind, babyId, record, today, onDone }: { kind: MedicalKind; babyId: string; record?: Rec; today: string; onDone: () => void }) {
  const f = useActionForm(saveMedicalRecord);
  useCloseOnSuccess(f.state, onDone);
  const statuses = MEDICAL_KINDS[kind].statuses as readonly string[];
  const id = (k: string) => `${kind}-${record?.id ?? "nouveau"}-${k}`;
  return (
    <form key={f.key} action={f.formAction} className="grid gap-4" noValidate>
      {record && <input type="hidden" name="id" value={record.id} />}
      <input type="hidden" name="baby_id" value={babyId} />
      <input type="hidden" name="kind" value={kind} />
      <FormField id={id("titre")} name="title" label="Intitulé" defaultValue={f.pick("title", record?.title)} errors={f.e.title} required />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id={id("date")} name="occurred_on" type="date" label={DATE_LABEL[kind]} defaultValue={f.pick("occurred_on", record?.occurred_on ?? (record ? null : today))} errors={f.e.occurred_on} />
        {statuses.length > 1 && (
          <SelectField
            id={id("etat")}
            name="status"
            label="État"
            options={statuses.map((s) => ({ value: s, label: MEDICAL_STATUS[s] }))}
            defaultValue={f.pick("status", record?.status ?? statuses[0])}
            errors={f.e.status}
          />
        )}
      </div>
      <TextareaField id={id("details")} name="details" label="Détails" rows={3} defaultValue={f.pick("details", record?.details)} errors={f.e.details} />
      <FormMessage status={f.state.status === "error" ? "error" : "idle"} message={errorMessage(f.state)} />
      <Button type="submit" disabled={f.pending} className="w-full sm:w-auto sm:justify-self-start">
        {f.pending ? "Enregistrement…" : record ? "Enregistrer les modifications" : "Ajouter"}
      </Button>
    </form>
  );
}

export function AddRecordButton({ kind, babyId, today }: { kind: MedicalKind; babyId: string; today: string }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const one = MEDICAL_KINDS[kind].one;
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} aria-label={`Ajouter : ${one.toLowerCase()}`}>
        <PlusIcon aria-hidden /> Ajouter
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title={`Ajouter : ${one.toLowerCase()}`}>
        <RecordForm kind={kind} babyId={babyId} today={today} onDone={close} />
      </Dialog>
    </>
  );
}

export function RecordActions({ record, babyId, today }: { record: Rec; babyId: string; today: string }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const close = () => setOpen(false);
  const remove = () => {
    if (!window.confirm(`Supprimer définitivement « ${record.title} » du dossier ?`)) return;
    startTransition(async () => {
      const res = await deleteMedicalRecord(record.id);
      if (res.ok) toast.success("Supprimé du dossier.");
      else toast.error("La suppression n'a pas abouti.");
    });
  };
  return (
    <div className="flex shrink-0">
      <Button size="icon" variant="ghost" onClick={() => setOpen(true)} aria-label={`Modifier : ${record.title}`}>
        <PencilIcon aria-hidden />
      </Button>
      <Button size="icon" variant="ghost" onClick={remove} disabled={pending} aria-label={`Supprimer : ${record.title}`}>
        <Trash2Icon aria-hidden />
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title="Modifier">
        <RecordForm kind={record.kind as MedicalKind} babyId={babyId} record={record} today={today} onDone={close} />
      </Dialog>
    </div>
  );
}

/* --------------------------------- Documents --------------------------------- */

const DOC_OPTIONS = Object.entries(DOC_TYPES).map(([value, label]) => ({ value, label }));

function UploadForm({ babies, onDone }: { babies: { id: string; first_name: string }[]; onDone: () => void }) {
  const f = useActionForm(uploadDocument);
  useCloseOnSuccess(f.state, onDone);
  return (
    <form key={f.key} action={f.formAction} className="grid gap-4" noValidate>
      <div className="grid gap-1.5">
        <label htmlFor="doc-fichier" className="text-sm font-medium">
          Fichier
        </label>
        <input
          id="doc-fichier"
          name="file"
          type="file"
          required
          accept="application/pdf,image/jpeg,image/png,image/webp"
          aria-describedby="doc-fichier-aide"
          aria-invalid={f.e.file?.length ? true : undefined}
          className="rounded-full border bg-white/80 p-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-sage-soft file:px-3 file:py-2 file:font-semibold"
        />
        <p id="doc-fichier-aide" className={f.e.file?.length ? "text-xs text-low" : "text-xs text-muted-foreground"}>
          {f.e.file?.[0] ?? "PDF, JPEG, PNG ou WebP, 10 Mo maximum."}
        </p>
      </div>
      <FormField id="doc-titre" name="title" label="Titre" placeholder="Ordonnance du pédiatre" defaultValue={f.pick("title", null)} errors={f.e.title} required />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField id="doc-type" name="doc_type" label="Type" options={DOC_OPTIONS} defaultValue={f.pick("doc_type", "prescription")} errors={f.e.doc_type} />
        <SelectField
          id="doc-bebe"
          name="baby_id"
          label="Bébé concerné"
          placeholder="Tout le foyer"
          options={babies.map((b) => ({ value: b.id, label: b.first_name }))}
          defaultValue={f.pick("baby_id", babies.length === 1 ? babies[0].id : null)}
          errors={f.e.baby_id}
        />
        <FormField id="doc-date" name="document_date" type="date" label="Date du document" defaultValue={f.pick("document_date", null)} errors={f.e.document_date} />
        <FormField id="doc-expiration" name="expires_on" type="date" label="Expire le" defaultValue={f.pick("expires_on", null)} errors={f.e.expires_on} />
      </div>
      <TextareaField id="doc-commentaire" name="comment" label="Commentaire" rows={2} defaultValue={f.pick("comment", null)} errors={f.e.comment} />
      <FormMessage status={f.state.status === "error" ? "error" : "idle"} message={errorMessage(f.state)} />
      <Button type="submit" disabled={f.pending} className="w-full sm:w-auto sm:justify-self-start">
        {f.pending ? "Envoi…" : "Ajouter le document"}
      </Button>
    </form>
  );
}

export function UploadDocumentButton({ babies }: { babies: { id: string; first_name: string }[] }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <FileUpIcon aria-hidden /> Ajouter un document
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title="Ajouter un document" description="Le fichier est rangé dans l'espace privé de votre foyer.">
        <UploadForm babies={babies} onDone={close} />
      </Dialog>
    </>
  );
}

export function DeleteDocumentButton({ id, title }: { id: string; title: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      size="icon"
      variant="ghost"
      disabled={pending}
      aria-label={`Supprimer : ${title}`}
      onClick={() => {
        if (!window.confirm(`Supprimer définitivement le document « ${title} » ? Le fichier sera effacé.`)) return;
        startTransition(async () => {
          const res = await deleteDocument(id);
          if (res.ok) toast.success("Document supprimé.");
          else toast.error("Le document n'a pas pu être supprimé.");
        });
      }}
    >
      <Trash2Icon aria-hidden />
    </Button>
  );
}
