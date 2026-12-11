import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getBabies, getSessionUser, requireArea } from "@/lib/auth/dal";
import { TRIAL_LOCKED } from "@/lib/auth/trial";
import { formatAge } from "@/lib/baby/age";
import { formatDate, parisDayKey } from "@/lib/time";
import { BabyAvatar } from "@/components/baby/baby-avatar";
import { BabyForm } from "./baby-form";
import { BabyPhotoForm } from "./photo-form";

export const metadata: Metadata = { title: "Profil bébé" };

export default async function BabyPage() {
  await requireArea("suivi");
  const [babies, user] = await Promise.all([getBabies(), getSessionUser()]);
  const isTrial = user?.isAnonymous === true;
  const todayKey = parisDayKey(new Date());

  if (babies.length === 0) {
    return (
      <>
        <PageHeader title="Ajouter votre bébé" description="Quelques informations suffisent pour commencer le suivi." />
        <Card className="max-w-xl">
          <CardContent>
            <BabyForm todayKey={todayKey} />
          </CardContent>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader title={babies.length > 1 ? "Profils bébé" : "Profil bébé"} />
      <div className="grid gap-4 lg:grid-cols-2">
        {babies.map((baby) => (
          <Card key={baby.id}>
            <CardHeader className="flex flex-row items-center gap-4">
              <BabyAvatar baby={baby} size="lg" />
              <div className="grid gap-1">
                <CardTitle className="text-lg">{baby.first_name}</CardTitle>
                <CardDescription>
                  {formatAge(baby.birth_date, todayKey)} · né{baby.sex === "female" ? "e" : ""} le {formatDate(baby.birth_date)}
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="grid gap-6">
              {isTrial ? (
                <p className="text-sm text-muted-foreground">{TRIAL_LOCKED.upload}</p>
              ) : (
                <BabyPhotoForm babyId={baby.id} firstName={baby.first_name} hasPhoto={Boolean(baby.photo_path)} />
              )}
              <BabyForm baby={baby} todayKey={todayKey} />
            </CardContent>
          </Card>
        ))}
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Ajouter un autre bébé</CardTitle>
            <CardDescription>Jumeaux, frère ou sœur : chaque enfant a son propre suivi.</CardDescription>
          </CardHeader>
          <CardContent>
            <details>
              <summary className="cursor-pointer text-sm font-semibold text-sage-strong">Afficher le formulaire</summary>
              <div className="mt-4">
                <BabyForm todayKey={todayKey} />
              </div>
            </details>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
