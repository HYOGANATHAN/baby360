import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SignUpForm } from "./sign-up-form";

export const metadata: Metadata = { title: "Créer un compte" };

export default function SignUpPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h1" className="text-xl">Créer votre compte</CardTitle>
        <CardDescription>Gratuit. Votre foyer est créé automatiquement ; vous pourrez inviter le second parent ensuite.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        <SignUpForm />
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
