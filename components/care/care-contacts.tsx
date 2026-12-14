"use client";

import { MailIcon, MapPinIcon, PencilIcon, PhoneIcon, PlusIcon, Trash2Icon, UserRoundIcon } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { SelectField, TextareaField } from "@/components/forms/choice-fields";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { errorMessage, useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { CONTACT_KINDS, type CareContact, type ContactKind, telHref } from "@/lib/care/contacts";
import { deleteCareContact, saveCareContact } from "@/app/(app)/sante/actions";
import { EmailCaptureField } from "@/components/email/email-capture-field";

function ContactForm({ contact, kind, onDone }: { contact?: CareContact; kind: ContactKind; onDone: () => void }) {
  const f = useActionForm(saveCareContact);
  useEffect(() => {
    if (f.state.status === "success") onDone();
  }, [f.state, onDone]);
  const id = (k: string) => `soignant-${contact?.id ?? "nouveau"}-${k}`;
  return (
    <form key={f.key} action={f.formAction} className="grid gap-4" noValidate>
      {contact && <input type="hidden" name="id" value={contact.id} />}
      <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
        <SelectField
          id={id("type")}
          name="kind"
          label="Type"
          options={(Object.keys(CONTACT_KINDS) as ContactKind[]).map((k) => ({ value: k, label: CONTACT_KINDS[k] }))}
          defaultValue={f.pick("kind", contact?.kind ?? kind)}
          errors={f.e.kind}
        />
        <FormField id={id("nom")} name="name" label="Nom" placeholder="Dr Martin" defaultValue={f.pick("name", contact?.name)} errors={f.e.name} required />
      </div>
      <FormField id={id("adresse")} name="address" label="Adresse" placeholder="12 rue des Lilas, 75011 Paris" defaultValue={f.pick("address", contact?.address)} errors={f.e.address} autoComplete="off" />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id={id("tel")} name="phone" type="tel" inputMode="tel" label="Téléphone" defaultValue={f.pick("phone", contact?.phone)} errors={f.e.phone} />
        <EmailCaptureField id={id("email")} name="email" label="E-mail" defaultValue={f.pick("email", contact?.email) ?? ""} errors={f.e.email} />
      </div>
      <TextareaField id={id("notes")} name="notes" label="Notes" rows={2} placeholder="Horaires, prise de rendez-vous en ligne…" defaultValue={f.pick("notes", contact?.notes)} errors={f.e.notes} />
      <FormMessage status={f.state.status === "error" ? "error" : "idle"} message={errorMessage(f.state)} />
      <Button type="submit" disabled={f.pending} className="w-full sm:w-auto sm:justify-self-start">
        {f.pending ? "Enregistrement…" : contact ? "Enregistrer les modifications" : "Ajouter"}
      </Button>
    </form>
  );
}

export function AddCareContactButton({ kind = "pediatrician", label = "Ajouter un pédiatre" }: { kind?: ContactKind; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <PlusIcon aria-hidden /> {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title={label} description="Visible par votre foyer. L'e-mail sert à envoyer le rapport ou la carte mutuelle.">
        <ContactForm kind={kind} onDone={() => setOpen(false)} />
      </Dialog>
    </>
  );
}

function ContactActions({ contact }: { contact: CareContact }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const remove = () => {
    if (!window.confirm(`Supprimer « ${contact.name} » de vos soignants ?`)) return;
    startTransition(async () => {
      const res = await deleteCareContact(contact.id);
      if (res.ok) toast.success("Supprimé.");
      else toast.error("La suppression n'a pas abouti.");
    });
  };
  return (
    <div className="-mt-2 -mr-2 flex shrink-0">
      <Button size="icon" variant="ghost" onClick={() => setOpen(true)} aria-label={`Modifier : ${contact.name}`}>
        <PencilIcon aria-hidden />
      </Button>
      <Button size="icon" variant="ghost" onClick={remove} disabled={pending} aria-label={`Supprimer : ${contact.name}`}>
        <Trash2Icon aria-hidden />
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title={`Modifier : ${contact.name}`}>
        <ContactForm contact={contact} kind={contact.kind} onDone={() => setOpen(false)} />
      </Dialog>
    </div>
  );
}

export function CareContactsSection({ contacts }: { contacts: CareContact[] }) {
  return (
    <section aria-labelledby="mes-soignants" className="mb-5">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="mes-soignants" className="text-lg font-bold">
            Mes soignants
          </h2>
          <p className="text-sm text-muted-foreground">Votre pédiatre, votre médecin, votre pharmacie : leurs coordonnées à portée de main.</p>
        </div>
        <AddCareContactButton />
      </div>
      {contacts.length === 0 ? (
        <p className="flex items-center gap-3 rounded-[24px] glass ring-1 ring-white/70 p-4 text-sm">
          <UserRoundIcon aria-hidden className="size-5 shrink-0 text-muted-foreground" />
          Aucun soignant enregistré. Ajoutez votre pédiatre pour l&apos;appeler ou lui envoyer le rapport en un geste.
        </p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2" aria-label="Mes soignants">
          {contacts.map((c) => (
            <li key={c.id} className="grid gap-1.5 rounded-[24px] glass ring-1 ring-white/70 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="rounded-full bg-sky px-2.5 py-1 text-xs font-semibold text-[#2f5d86]">{CONTACT_KINDS[c.kind]}</span>
                  <h3 className="mt-2 font-bold break-words">{c.name}</h3>
                </div>
                <ContactActions contact={c} />
              </div>
              {c.address && (
                <a
                  className="flex items-start gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:underline"
                  href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(c.address)}`}
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  <MapPinIcon aria-hidden className="mt-0.5 size-4 shrink-0" /> {c.address}
                </a>
              )}
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {c.phone && (
                  <a className="inline-flex items-center gap-1.5 font-semibold text-primary underline-offset-4 hover:underline" href={telHref(c.phone)}>
                    <PhoneIcon aria-hidden className="size-4" /> {c.phone}
                  </a>
                )}
                {c.email && (
                  <a className="inline-flex items-center gap-1.5 break-all text-primary underline-offset-4 hover:underline" href={`mailto:${c.email}`}>
                    <MailIcon aria-hidden className="size-4 shrink-0" /> {c.email}
                  </a>
                )}
              </div>
              {c.notes && <p className="text-sm text-muted-foreground">{c.notes}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
