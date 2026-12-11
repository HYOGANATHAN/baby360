"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { FormMessage } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { acceptInvitation } from "./actions";

const KEY = "b360_invitation";

/**
 * Le jeton arrive après « # » (jamais envoyé au serveur). Il est gardé dans
 * l'onglet le temps de se connecter ou de créer son compte, puis effacé.
 */
function readToken(): string {
  const fromHash = window.location.hash.slice(1);
  if (fromHash) {
    sessionStorage.setItem(KEY, fromHash);
    history.replaceState(null, "", window.location.pathname);
    return fromHash;
  }
  return sessionStorage.getItem(KEY) ?? "";
}

let cached: string | null = null;
const subscribe = () => () => {};
const getSnapshot = () => (cached ??= readToken());
const getServerSnapshot = () => null;

export function JoinCard({ signedInAs }: { signedInAs: string | null }) {
  const token = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  useEffect(() => () => void (cached = null), []);

  if (token === null) return <div className="h-32 animate-pulse rounded-xl bg-muted" aria-hidden />;
  if (!token) {
    return <FormMessage status="error" message="Aucune invitation trouvée : ouvrez le lien complet reçu de l'autre parent." />;
  }
  if (!signedInAs) {
    return (
      <div className="grid gap-3">
        <p className="text-sm">Pour rejoindre le foyer, connectez-vous ou créez votre compte avec l&apos;adresse e-mail à laquelle l&apos;invitation est destinée.</p>
        <Link href="/inscription?next=/rejoindre" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 font-semibold text-primary-foreground">
          Créer mon compte
        </Link>
        <Link href="/connexion?next=/rejoindre" className="inline-flex min-h-11 items-center justify-center rounded-xl border px-4 font-semibold">
          J&apos;ai déjà un compte
        </Link>
      </div>
    );
  }
  return (
    <div className="grid gap-3">
      <p className="text-sm">
        Connecté en tant que <strong>{signedInAs}</strong>. En rejoignant ce foyer, vous partagerez le suivi de bébé, les stocks, le budget et le
        calendrier avec l&apos;autre parent.
      </p>
      {error && <FormMessage status="error" message={error} />}
      <Button
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const res = await acceptInvitation(token);
            if (res && !res.ok) setError(res.message);
            else sessionStorage.removeItem(KEY);
          })
        }
      >
        {pending ? "Un instant…" : "Rejoindre le foyer"}
      </Button>
    </div>
  );
}
