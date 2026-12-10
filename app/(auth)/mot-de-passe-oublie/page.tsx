import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ResetRequestForm } from "./reset-request-form";

export const metadata: Metadata = { title: "Mot de passe oublié" };

export default function ForgotPasswordPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h1" className="text-xl">Mot de passe oublié</CardTitle>
        <CardDescription>Indiquez votre adresse : nous vous enverrons un lien pour en choisir un nouveau.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        <ResetRequestForm />
        <Link href="/connexion" className="text-center text-sm font-medium text-sage-strong hover:underline">
          Retour à la connexion
        </Link>
      </CardContent>
    </Card>
  );
}
