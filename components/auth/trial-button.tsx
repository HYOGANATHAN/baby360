"use client";

import { useFormStatus } from "react-dom";
import { SparklesIcon } from "lucide-react";
import { startTrial } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="outline" size="lg" disabled={pending} className="w-full">
      <SparklesIcon aria-hidden /> {pending ? "Préparation…" : "Essayer sans compte"}
    </Button>
  );
}

/** Ouvre un essai sans compte : foyer personnel, transformable plus tard en vrai compte. */
export function TrialButton({ unavailable }: { unavailable?: boolean }) {
  return (
    <form action={startTrial} className="grid gap-2">
      {unavailable && (
        <p className="rounded-xl bg-warn-soft px-3 py-2.5 text-sm font-medium text-warn" role="alert">
          L&apos;essai sans compte n&apos;est pas disponible pour le moment. Créez un compte ou réessayez plus tard.
        </p>
      )}
      <Submit />
      <p className="text-center text-xs text-muted-foreground">
        Sans e-mail ni mot de passe. Vos saisies restent liées à ce navigateur ; créez votre compte quand vous voulez pour les garder.
        Démonstration : aucune donnée médicale réelle.
      </p>
    </form>
  );
}

/** Séparateur « ou » entre le formulaire et l'essai. */
export function OrSeparator() {
  return (
    <div className="flex items-center gap-3 text-xs font-medium text-muted-foreground" aria-hidden>
      <span className="h-px flex-1 bg-border" /> ou <span className="h-px flex-1 bg-border" />
    </div>
  );
}
