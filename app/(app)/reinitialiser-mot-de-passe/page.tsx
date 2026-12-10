import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/dal";
import { NewPasswordForm } from "./new-password-form";

export const metadata: Metadata = { title: "Nouveau mot de passe" };

/** Page privée : on y arrive connecté, soit depuis les paramètres, soit par le lien de réinitialisation reçu par e-mail. */
export default async function ResetPasswordPage() {
  await requireUser();
  return (
    <>
      <PageHeader title="Nouveau mot de passe" />
      <Card className="max-w-md">
        <CardContent>
          <NewPasswordForm />
        </CardContent>
      </Card>
    </>
  );
}
