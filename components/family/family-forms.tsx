"use client";

import { CopyIcon, LogOutIcon, MailPlusIcon, PlusIcon, Trash2Icon, UserMinusIcon, XIcon } from "lucide-react";
import { useActionState, useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";
import { SelectField } from "@/components/forms/choice-fields";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { errorMessage, useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  type InvitationState,
  createInvitation,
  deleteTask,
  leaveHousehold,
  removeMember,
  revokeInvitation,
  saveTask,
  setTaskDone,
} from "@/app/(app)/famille/actions";

/* ------------------------------- Invitation ------------------------------- */

/**
 * Reste monté même quand le foyer est complet : après création, la page se
 * rafraîchit (invitation en attente) mais le lien, montré une seule fois,
 * doit rester affiché.
 */
export function InviteForm({ blockedReason }: { blockedReason: string | null }) {
  const [state, action, pending] = useActionState<InvitationState, FormData>(createInvitation, { status: "idle" });
  const [copied, setCopied] = useState(false);

  if (state.status === "success" && state.link) {
    const link = state.link;
    return (
      <div className="grid gap-3 rounded-xl bg-ok-soft p-4" role="status">
        <p className="text-sm font-semibold">Invitation créée pour {state.email}.</p>
        <p className="text-sm">
          Envoyez ce lien vous-même (SMS, messagerie…) : Baby 360 n&apos;envoie pas d&apos;e-mail dans cette version. Il est valable 7 jours, une
          seule fois, et seulement pour cette adresse. Il ne sera plus affiché ensuite.
        </p>
        <label htmlFor="lien-invitation" className="text-xs font-medium">
          Lien d&apos;invitation
        </label>
        <div className="flex flex-wrap gap-2">
          <input id="lien-invitation" readOnly value={link} onFocus={(e) => e.currentTarget.select()} className="min-h-11 min-w-0 flex-1 rounded-full border bg-white/80 px-3 text-sm" />
          <Button
            type="button"
            variant="outline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                setCopied(true);
                toast.success("Lien copié.");
              } catch {
                toast.error("Copie impossible : sélectionnez le lien et copiez-le.");
              }
            }}
          >
            <CopyIcon aria-hidden /> {copied ? "Copié" : "Copier"}
          </Button>
        </div>
      </div>
    );
  }

  if (blockedReason) return <p className="text-sm text-muted-foreground">{blockedReason}</p>;
  const v = state.status === "error" ? state.values : undefined;
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end" noValidate>
      <FormField
        id="invitation-email"
        name="email"
        type="email"
        autoComplete="off"
        label="Adresse e-mail du second parent"
        defaultValue={v?.email ?? ""}
        errors={state.fieldErrors?.email}
        required
      />
      <Button type="submit" disabled={pending}>
        <MailPlusIcon aria-hidden /> {pending ? "Création…" : "Créer l'invitation"}
      </Button>
      <div className="sm:col-span-2">
        <FormMessage status={state.status === "error" ? "error" : "idle"} message={state.status === "error" ? state.message : undefined} />
      </div>
    </form>
  );
}

export function RevokeInvitationButton({ id, email }: { id: string; email: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="outline"
      disabled={pending}
      aria-label={`Annuler l'invitation : ${email}`}
      onClick={() => {
        if (!window.confirm(`Annuler l'invitation envoyée à ${email} ? Le lien ne fonctionnera plus.`)) return;
        startTransition(async () => {
          const res = await revokeInvitation(id);
          if (res.ok) toast.success("Invitation annulée.");
          else toast.error("L'invitation n'a pas pu être annulée.");
        });
      }}
    >
      <XIcon aria-hidden /> Annuler
    </Button>
  );
}

export function RemoveMemberButton({ userId, name }: { userId: string; name: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="outline"
      disabled={pending}
      aria-label={`Retirer du foyer : ${name}`}
      onClick={() => {
        if (!window.confirm(`Retirer ${name} du foyer ? ${name} n'aura plus accès aux données de bébé. Les données restent dans votre foyer.`)) return;
        startTransition(async () => {
          const res = await removeMember(userId);
          if (res.ok) toast.success(`${name} a été retiré du foyer.`);
          else toast.error(res.message ?? "Le retrait n'a pas abouti.");
        });
      }}
    >
      <UserMinusIcon aria-hidden /> Retirer
    </Button>
  );
}

export function LeaveHouseholdButton() {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={() => {
        if (!window.confirm("Quitter ce foyer ? Vous n'aurez plus accès à ses données ; elles restent à l'autre parent.")) return;
        startTransition(async () => {
          const res = await leaveHousehold();
          if (res && !res.ok) toast.error("Vous ne pouvez pas quitter ce foyer.");
        });
      }}
    >
      <LogOutIcon aria-hidden /> Quitter le foyer
    </Button>
  );
}

/* --------------------------------- Tâches --------------------------------- */

type Member = { user_id: string; name: string };
export type Task = { id: string; title: string; assigned_to: string | null; due_on: string | null; done_at: string | null; due?: { label: string; late: boolean } | null; dueText?: string | null };

export function TaskForm({ members, today }: { members: Member[]; today: string }) {
  const f = useActionForm(saveTask);
  return (
    <form key={f.key} action={f.formAction} className="grid gap-3 sm:grid-cols-2 sm:items-end" noValidate>
      <div className="sm:col-span-2">
        <FormField id="tache-titre" name="title" label="Nouvelle tâche" placeholder="Prendre rendez-vous chez le pédiatre" defaultValue={f.pick("title", null)} errors={f.e.title} required />
      </div>
      <SelectField
        id="tache-pour"
        name="assigned_to"
        label="Pour"
        placeholder="Personne en particulier"
        options={members.map((m) => ({ value: m.user_id, label: m.name }))}
        defaultValue={f.pick("assigned_to", null)}
        errors={f.e.assigned_to}
      />
      <FormField id="tache-echeance" name="due_on" type="date" label="Échéance" min={today} defaultValue={f.pick("due_on", null)} errors={f.e.due_on} />
      <Button type="submit" disabled={f.pending} className="justify-self-start">
        <PlusIcon aria-hidden /> Ajouter
      </Button>
      <div className="sm:col-span-2">
        <FormMessage status={f.state.status === "error" ? "error" : "idle"} message={errorMessage(f.state)} />
      </div>
    </form>
  );
}

export function TaskList({ tasks, members }: { tasks: Task[]; members: Member[] }) {
  const [optimistic, setDone] = useOptimistic(tasks, (state, { id, done }: { id: string; done: boolean }) =>
    state.map((t) => (t.id === id ? { ...t, done_at: done ? new Date().toISOString() : null } : t)),
  );
  const [, startTransition] = useTransition();
  const name = new Map(members.map((m) => [m.user_id, m.name]));
  if (optimistic.length === 0) return <p className="text-sm text-muted-foreground">Aucune tâche pour l&apos;instant.</p>;
  return (
    <ul aria-label="Tâches" className="divide-y">
      {optimistic.map((t) => (
        <li key={t.id} className="flex items-center gap-2 py-1">
          <label className="flex min-h-12 flex-1 cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={Boolean(t.done_at)}
              onChange={(e) => {
                const done = e.target.checked;
                startTransition(async () => {
                  setDone({ id: t.id, done });
                  const res = await setTaskDone(t.id, done);
                  if (!res.ok) toast.error("La tâche n'a pas pu être mise à jour.");
                });
              }}
              className="size-5 shrink-0 accent-[var(--sage-strong)]"
            />
            <span className="min-w-0 flex-1">
              <span className={cn("block", t.done_at && "text-muted-foreground line-through")}>{t.title}</span>
              <span className="text-xs text-muted-foreground">
                {[t.assigned_to ? `Pour ${name.get(t.assigned_to) ?? "un parent"}` : null, t.dueText].filter(Boolean).join(" · ")}
                {!t.done_at && t.due && (
                  <span className={cn("ml-1 rounded-md px-1.5 py-0.5 font-semibold", t.due.late ? "bg-low-soft text-low" : "bg-warn-soft text-warn")}>{t.due.label}</span>
                )}
              </span>
            </span>
          </label>
          <DeleteTaskButton id={t.id} title={t.title} />
        </li>
      ))}
    </ul>
  );
}

function DeleteTaskButton({ id, title }: { id: string; title: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      size="icon"
      variant="ghost"
      disabled={pending}
      aria-label={`Supprimer la tâche : ${title}`}
      onClick={() => {
        if (!window.confirm(`Supprimer définitivement la tâche « ${title} » ?`)) return;
        startTransition(async () => {
          const res = await deleteTask(id);
          if (res.ok) toast.success("Tâche supprimée.");
          else toast.error("La tâche n'a pas pu être supprimée.");
        });
      }}
    >
      <Trash2Icon aria-hidden />
    </Button>
  );
}
