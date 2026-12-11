import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { safeRedirectPath } from "@/lib/auth/routes";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { OrSeparator, TrialButton } from "@/components/auth/trial-button";
import { SignUpForm } from "./sign-up-form";

export const metadata: Metadata = { title: "Créer un compte" };

async function SignUpWithParams({ searchParams }: Pick<PageProps<"/inscription">, "searchParams">) {
  const params = await searchParams;
  return <SignUpForm next={safeRedirectPath(params.next)} />;
}

export default function SignUpPage({ searchParams }: PageProps<"/inscription">) {
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h1" className="text-xl">Créer votre compte</CardTitle>
        <CardDescription>Gratuit. Votre foyer est créé automatiquement ; vous pourrez ensuite inviter l&apos;autre parent et vos proches.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        <Suspense fallback={<div className="h-80 animate-pulse rounded-xl bg-muted" aria-hidden />}>
          <SignUpWithParams searchParams={searchParams} />
        </Suspense>
        <OrSeparator />
        <TrialButton />
        <p className="text-center text-sm text-muted-foreground">
          Déjà inscrit ?{" "}
          <Link href="/connexion" className="font-semibold text-sage-strong hover:underline">
            Se connecter
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
