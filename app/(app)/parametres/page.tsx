import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getAppContext } from "@/lib/auth/dal";
import { HouseholdForm, ProfileForm } from "./settings-forms";

export const metadata: Metadata = { title: "Paramètres" };

export default async function SettingsPage() {
  const { user, profile, household, members } = await getAppContext();
  const me = members.find((m) => m.user_id === user.id);
  return (
    <>
      <PageHeader title="Paramètres" description="Votre profil, votre foyer et la sécurité du compte." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Mon profil</CardTitle>
            <CardDescription>{user.email}</CardDescription>
          </CardHeader>
          <CardContent>
            <ProfileForm displayName={profile.display_name} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Mon foyer</CardTitle>
            <CardDescription>Deux parents au maximum partagent les mêmes données.</CardDescription>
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
            <p className="text-xs text-muted-foreground">
              L&apos;invitation du second parent depuis l&apos;interface arrive avec le module Famille (phase 5) ; la logique
              sécurisée est déjà en place côté base de données.
            </p>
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
            <p className="text-muted-foreground">
              Export et suppression du compte (RGPD) : prévus en phase 6, voir docs/SECURITY.md.
            </p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
