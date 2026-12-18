import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { NotificationSettings } from "@/components/pwa/notification-settings";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getAppContext } from "@/lib/auth/dal";
import { DeleteAccountForm } from "./account-forms";
import { HouseholdForm, ProfileForm } from "./settings-forms";
import { TrialAccountForm } from "./trial-account-form";

export const metadata: Metadata = { title: "Paramètres" };

export default async function SettingsPage() {
  const { user, profile, household, members } = await getAppContext();
  const me = members.find((m) => m.user_id === user.id);
  return (
    <>
      <PageHeader title="Paramètres" description="Votre profil, votre foyer et la sécurité du compte.">
        {profile.is_admin && (
          <Link href="/admin" className="inline-flex min-h-11 items-center rounded-full bg-ink px-4 text-sm font-semibold text-white shadow-sm">
            Administration
          </Link>
        )}
      </PageHeader>
      <div className="grid gap-4 lg:grid-cols-2">
        {user.isAnonymous && (
          <Card id="creer-mon-compte" className="scroll-mt-24 ring-2 ring-sage-strong lg:col-span-2">
            <CardHeader>
              <CardTitle>Créer mon compte</CardTitle>
              <CardDescription>
                Vous êtes en essai sans compte. Ajoutez une adresse e-mail et un mot de passe : vous retrouverez vos saisies sur tous vos
                appareils, et vous pourrez inviter vos proches et ajouter des documents.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <TrialAccountForm />
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader>
            <CardTitle>Mon profil</CardTitle>
            <CardDescription>{user.email ?? "Essai sans compte"}</CardDescription>
          </CardHeader>
          <CardContent>
            <ProfileForm displayName={profile.display_name} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Mon foyer</CardTitle>
            <CardDescription>Jusqu&apos;à 8 membres (papa, maman, proches), chacun avec ses propres droits.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-5">
            <HouseholdForm name={household.name} canEdit={me?.role === "owner"} />
            <ul className="grid gap-2">
              {members.map((m) => (
                <li key={m.user_id} className="flex items-center gap-3 text-sm">
                  <span
                    className="grid size-8 place-items-center rounded-full text-xs font-bold text-white"
                    style={{ background: m.profile?.avatar_color ?? "#87b5a2" }}
                    aria-hidden
                  >
                    {(m.profile?.display_name ?? "?").charAt(0).toUpperCase()}
                  </span>
                  <span className="flex-1 font-medium">
                    {m.profile?.display_name ?? "Parent"}
                    {m.user_id === user.id && " (vous)"}
                  </span>
                  <Badge variant="secondary">{m.role === "owner" ? "Propriétaire" : "Parent"}</Badge>
                </li>
              ))}
            </ul>
            <Link href="/famille" className="text-sm font-semibold text-sage-strong hover:underline">
              Ajouter un membre, régler les droits →
            </Link>
          </CardContent>
        </Card>

        <Card id="notifications" className="scroll-mt-24">
          <CardHeader>
            <CardTitle>Notifications</CardTitle>
            <CardDescription>Rappels de repas, de change et de médicament sur ce téléphone, même application fermée.</CardDescription>
          </CardHeader>
          <CardContent>
            <NotificationSettings />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Sécurité</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 text-sm">
            <Link href="/reinitialiser-mot-de-passe" className="font-semibold text-sage-strong hover:underline">
              Changer mon mot de passe
            </Link>
            <Link href="/confidentialite" className="font-semibold text-sage-strong hover:underline">
              Politique de confidentialité
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Mes données</CardTitle>
            <CardDescription>Une copie lisible de tout ce que Baby 360 conserve pour votre compte et votre foyer.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2 text-sm">
            <a
              href="/parametres/export"
              download
              className="inline-flex min-h-11 items-center justify-center justify-self-start rounded-xl border px-4 font-semibold hover:bg-muted"
            >
              Télécharger mes données (JSON)
            </a>
            <p className="text-xs text-muted-foreground">
              Format JSON, réutilisable dans un autre service. Les fichiers (documents, photos) se téléchargent depuis leur page.
            </p>
          </CardContent>
        </Card>

        <Card className="border-destructive/40 lg:col-span-2">
          <CardHeader>
            <CardTitle as="h2">Supprimer mon compte</CardTitle>
          </CardHeader>
          <CardContent>
            <DeleteAccountForm shared={members.length > 1} />
          </CardContent>
        </Card>
      </div>
      <p className="text-center text-xs text-muted-foreground">Version de l&apos;application : {process.env.NEXT_PUBLIC_BUILD_ID ?? "local"}</p>
    </>
  );
}
