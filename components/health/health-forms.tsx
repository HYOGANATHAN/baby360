"use client";

import { CameraIcon, FileUpIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { SelectField, TextareaField } from "@/components/forms/choice-fields";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { errorMessage, useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DOC_SECTIONS, DOC_TYPES, type DocSection, type DocType, MEDICAL_KINDS, MEDICAL_STATUS, type MedicalKind } from "@/lib/health";
import type { FormState } from "@/lib/validation/form-state";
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

/** prefill : valeurs proposées pour une nouvelle fiche (saisie vocale). */
export function RecordForm({
  kind,
  babyId,
  record,
  prefill,
  today,
  onDone,
}: {
  kind: MedicalKind;
  babyId: string;
  record?: Rec;
  prefill?: { title: string; details?: string; occurred_on: string; status: string | null };
  today: string;
  onDone: () => void;
}) {
  const base = record ?? prefill;
  const f = useActionForm(saveMedicalRecord);
  useCloseOnSuccess(f.state, onDone);
  const statuses = MEDICAL_KINDS[kind].statuses as readonly string[];
  const id = (k: string) => `${kind}-${record?.id ?? "nouveau"}-${k}`;
  return (
    <form key={f.key} action={f.formAction} className="grid gap-4" noValidate>
      {record && <input type="hidden" name="id" value={record.id} />}
      <input type="hidden" name="baby_id" value={babyId} />
      <input type="hidden" name="kind" value={kind} />
      <FormField id={id("titre")} name="title" label="Intitulé" defaultValue={f.pick("title", base?.title)} errors={f.e.title} required />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id={id("date")} name="occurred_on" type="date" label={DATE_LABEL[kind]} defaultValue={f.pick("occurred_on", base?.occurred_on ?? (record ? null : today))} errors={f.e.occurred_on} />
        {statuses.length > 1 && (
          <SelectField
            id={id("etat")}
            name="status"
            label="État"
            options={statuses.map((s) => ({ value: s, label: MEDICAL_STATUS[s] }))}
            defaultValue={f.pick("status", base?.status ?? statuses[0])}
            errors={f.e.status}
          />
        )}
      </div>
      <TextareaField id={id("details")} name="details" label="Détails" rows={3} defaultValue={f.pick("details", base?.details)} errors={f.e.details} />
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


/**
 * Fichier du document : un PDF ou une image choisis sur l'appareil, ou une photo prise sur le moment
 * (le bouton « Prendre une photo » ouvre l'appareil photo du téléphone et remplit le même champ).
 */
function DocumentFilePicker({ errors }: { errors?: string[] }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const hasError = Boolean(errors?.length);
  return (
    <div className="grid gap-1.5">
      <label htmlFor="doc-fichier" className="text-sm font-medium">
        Fichier
      </label>
      <input
        ref={fileRef}
        id="doc-fichier"
        name="file"
        type="file"
        required
        accept="application/pdf,image/jpeg,image/png,image/webp"
        aria-describedby="doc-fichier-aide"
        aria-invalid={hasError ? true : undefined}
        onChange={(e) => setPicked(e.target.files?.[0]?.name ?? null)}
        className="rounded-full border bg-white/80 p-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-sage-soft file:px-3 file:py-2 file:font-semibold"
      />
      <label className="hidden min-h-11 w-fit cursor-pointer items-center gap-2 rounded-xl border bg-white/80 px-3 text-sm font-semibold has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50 [@media(pointer:coarse)]:inline-flex">
        <CameraIcon aria-hidden className="size-4" /> Prendre une photo
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          className="sr-only"
          onChange={(e) => {
            const files = e.target.files;
            if (!files?.length || !fileRef.current) return;
            fileRef.current.files = files;
            setPicked(files[0].name);
          }}
        />
      </label>
      <p id="doc-fichier-aide" className={hasError ? "text-xs text-low" : "text-xs text-muted-foreground"}>
        {errors?.[0] ?? "Document PDF ou image (JPEG, PNG, WebP), 10 Mo maximum. Sur téléphone, vous pouvez aussi prendre une photo."}
      </p>
      <p aria-live="polite" className="text-xs text-muted-foreground empty:hidden">
        {picked && (
          <>
            Fichier choisi : <span className="font-medium text-foreground">{picked}</span>
          </>
        )}
      </p>
    </div>
  );
}

function UploadForm({
  babies,
  onDone,
  section,
}: {
  babies: { id: string; first_name: string }[];
  onDone: () => void;
  section: DocSection;
}) {
  const f = useActionForm(uploadDocument);
  const config = DOC_SECTIONS[section];
  const types: readonly DocType[] = config.types;
  const typeOptions = types.map((t) => ({ value: t, label: DOC_TYPES[t] }));
  useCloseOnSuccess(f.state, onDone);
  return (
    <form key={f.key} action={f.formAction} className="grid gap-4" noValidate>
      <DocumentFilePicker errors={f.e.file} />
      <FormField id="doc-titre" name="title" label="Titre" placeholder={config.titlePlaceholder} defaultValue={f.pick("title", null)} errors={f.e.title} required />
      <div className="grid gap-4 sm:grid-cols-2">
        {types.length === 1 ? (
          <input type="hidden" name="doc_type" value={types[0]} />
        ) : (
          <SelectField id="doc-type" name="doc_type" label="Type" options={typeOptions} defaultValue={f.pick("doc_type", types[0])} errors={f.e.doc_type} />
        )}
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
        <FormField id="doc-expiration" name="expires_on" type="date" label={config.expiryLabel} defaultValue={f.pick("expires_on", null)} errors={f.e.expires_on} />
      </div>
      <TextareaField id="doc-commentaire" name="comment" label="Commentaire" rows={2} defaultValue={f.pick("comment", null)} errors={f.e.comment} />
      <FormMessage status={f.state.status === "error" ? "error" : "idle"} message={errorMessage(f.state)} />
      <Button type="submit" disabled={f.pending} className="w-full sm:w-auto sm:justify-self-start">
        {f.pending ? "Envoi…" : "Ajouter le document"}
      </Button>
    </form>
  );
}

export function UploadDocumentButton({ babies, section }: { babies: { id: string; first_name: string }[]; section: DocSection }) {
  const config = DOC_SECTIONS[section];
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <FileUpIcon aria-hidden /> {config.add}
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title={config.add} description="Le fichier est rangé dans l'espace privé de votre foyer.">
        <UploadForm babies={babies} onDone={close} section={section} />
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
