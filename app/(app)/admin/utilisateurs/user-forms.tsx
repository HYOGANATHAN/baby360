"use client";

import { BanIcon, KeyRoundIcon, ShieldCheckIcon, ShieldOffIcon, Trash2Icon, UnlockIcon } from "lucide-react";
import { useActionState, useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { errorMessage, useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { type FormState, initialFormState } from "@/lib/validation/form-state";
import { deleteUser, setUserAdmin, setUserBlocked, setUserPassword } from "../console-actions";

type Target = { id: string; email: string | null; name: string; blocked: boolean; isAdmin: boolean; sharedHousehold: boolean };

function PasswordForm({ user, onDone }: { user: Target; onDone: () => void }) {
  const f = useActionForm(setUserPassword);
  useEffect(() => {
    if (f.state.status === "success") onDone();
  }, [f.state, onDone]);
  return (
    <form key={f.key} action={f.formAction} className="grid gap-4" noValidate>
      <input type="hidden" name="user_id" value={user.id} />
      <p className="text-sm text-muted-foreground">
        Le mot de passe actuel n&apos;est jamais visible (il est chiffré). Choisissez-en un nouveau et transmettez-le à la
        personne par un moyen sûr ; ses sessions ouvertes seront fermées.
      </p>
      <FormField id={`mdp-${user.id}`} name="password" type="password" autoComplete="new-password" label="Nouveau mot de passe" hint="8 caractères minimum, avec au moins une lettre et un chiffre." errors={f.e.password} required />
      <FormField id={`mdp2-${user.id}`} name="confirm" type="password" autoComplete="new-password" label="Confirmer le mot de passe" errors={f.e.confirm} required />
      <FormMessage status={f.state.status === "error" ? "error" : "idle"} message={errorMessage(f.state)} />
      <Button type="submit" disabled={f.pending} className="justify-self-start">
        {f.pending ? "Enregistrement…" : "Enregistrer le mot de passe"}
      </Button>
    </form>
  );
}

function DeleteForm({ user, onDone }: { user: Target; onDone: () => void }) {
  // Le message part depuis l'action : la fiche du compte (et ce formulaire) disparaît aussitôt de la liste.
  const [state, action, pending] = useActionState(async (prev: FormState, fd: FormData) => {
    const result = await deleteUser(prev, fd);
    if (result.status === "success") toast.success(result.message);
    return result;
  }, initialFormState);
  useEffect(() => {
    if (state.status === "success") onDone();
  }, [state, onDone]);
  return (
    <form action={action} className="grid gap-4" noValidate>
      <input type="hidden" name="user_id" value={user.id} />
      <p className="text-sm">
        {user.sharedHousehold
          ? "Le compte et son profil seront effacés. Le foyer et ses données restent aux autres membres."
          : "Le compte, son foyer et toutes ses données (bébé, suivi, santé, documents, stocks, budget) seront effacés."}{" "}
        <strong>Action irréversible.</strong>
      </p>
      <FormField id={`suppr-${user.id}`} name="confirmation" label={`Pour confirmer, tapez ${user.email ?? "l'adresse e-mail"}`} autoComplete="off" errors={state.fieldErrors?.confirmation} required />
      <FormMessage status={state.status === "error" ? "error" : "idle"} message={state.status === "error" ? state.message : undefined} />
      <Button type="submit" variant="destructive" disabled={pending} className="justify-self-start">
        {pending ? "Suppression…" : "Supprimer définitivement"}
      </Button>
    </form>
  );
}

export function UserActions({ user, isSelf }: { user: Target; isSelf: boolean }) {
  const [dialog, setDialog] = useState<"password" | "delete" | null>(null);
  const [pending, startTransition] = useTransition();
  const close = () => setDialog(null);
  const run = (fn: () => Promise<{ ok: boolean; message: string }>) =>
    startTransition(async () => {
      const res = await fn();
      if (res.ok) toast.success(res.message);
      else toast.error(res.message);
    });
  const who = user.email ?? user.name;

  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" size="sm" onClick={() => setDialog("password")} aria-label={`Changer le mot de passe de ${who}`}>
        <KeyRoundIcon aria-hidden /> Mot de passe
      </Button>
      {!isSelf && (
        <>
          <Button
            variant="outline"
            size="sm"
            disabled={pending}
            onClick={() => run(() => setUserBlocked(user.id, !user.blocked))}
            aria-label={`${user.blocked ? "Débloquer" : "Bloquer"} ${who}`}
          >
            {user.blocked ? <UnlockIcon aria-hidden /> : <BanIcon aria-hidden />} {user.blocked ? "Débloquer" : "Bloquer"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={pending}
            onClick={() => run(() => setUserAdmin(user.id, !user.isAdmin))}
            aria-label={`${user.isAdmin ? "Retirer administrateur" : "Rendre administrateur"} ${who}`}
          >
            {user.isAdmin ? <ShieldOffIcon aria-hidden /> : <ShieldCheckIcon aria-hidden />} {user.isAdmin ? "Retirer administrateur" : "Rendre administrateur"}
          </Button>
          <Button variant="destructive" size="sm" onClick={() => setDialog("delete")} aria-label={`Supprimer le compte ${who}`}>
            <Trash2Icon aria-hidden /> Supprimer
          </Button>
        </>
      )}
      <Dialog open={dialog === "password"} onOpenChange={(o) => setDialog(o ? "password" : null)} title="Nouveau mot de passe" description={who}>
        <PasswordForm user={user} onDone={close} />
      </Dialog>
      <Dialog open={dialog === "delete"} onOpenChange={(o) => setDialog(o ? "delete" : null)} title="Supprimer le compte" description={who}>
        <DeleteForm user={user} onDone={close} />
      </Dialog>
    </div>
  );
}
