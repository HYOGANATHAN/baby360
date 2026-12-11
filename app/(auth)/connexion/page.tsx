import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { OrSeparator, TrialButton } from "@/components/auth/trial-button";
import { safeRedirectPath } from "@/lib/auth/routes";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Connexion" };

export default function SignInPage({ searchParams }: PageProps<"/connexion">) {
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h1" className="text-xl">Bon retour parmi nous</CardTitle>
        <CardDescription>Connectez-vous pour retrouver le suivi de votre foyer.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" aria-hidden />}>
          <SignInWithParams searchParams={searchParams} />
        </Suspense>
        <div className="flex flex-col gap-2 text-center text-sm">
          <Link href="/mot-de-passe-oublie" className="font-medium text-sage-strong hover:underline">
            Mot de passe oublié ?
          </Link>
          <p className="text-muted-foreground">
            Pas encore de compte ?{" "}
            <Link href="/inscription" className="font-semibold text-sage-strong hover:underline">
              Créer un compte
            </Link>
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

/** Lit la destination demandée (?next=) et l'éventuelle erreur de lien (?erreur=lien). */
async function SignInWithParams({ searchParams }: Pick<PageProps<"/connexion">, "searchParams">) {
  const params = await searchParams;
  return (
    <>
      {params.compte === "bloque" && (
        <p className="rounded-xl bg-low-soft px-3 py-2.5 text-sm font-medium text-low" role="alert">
          Ce compte est bloqué. Contactez l&apos;administrateur du service.
        </p>
      )}
      {params.compte === "supprime" && (
        <p className="rounded-xl bg-ok-soft px-3 py-2.5 text-sm font-medium text-ok" role="status">
          Votre compte a été supprimé.
        </p>
      )}
      {params.erreur === "lien" && (
        <p className="rounded-xl bg-warn-soft px-3 py-2.5 text-sm font-medium text-warn" role="alert">
          Ce lien n&apos;est plus valide. Connectez-vous ou demandez un nouveau lien.
        </p>
      )}
      <SignInForm next={safeRedirectPath(params.next)} />
      <OrSeparator />
      <TrialButton unavailable={params.essai === "indisponible"} />
    </>
  );
}
