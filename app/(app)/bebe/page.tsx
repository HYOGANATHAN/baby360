import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getBabies } from "@/lib/auth/dal";
import { formatAge } from "@/lib/baby/age";
import { formatDate, parisDayKey } from "@/lib/time";
import { BabyForm } from "./baby-form";

export const metadata: Metadata = { title: "Profil bébé" };

export default async function BabyPage() {
  const babies = await getBabies();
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
            <CardHeader>
              <CardTitle className="text-lg">{baby.first_name}</CardTitle>
              <CardDescription>
                {formatAge(baby.birth_date, todayKey)} · né{baby.sex === "female" ? "e" : ""} le {formatDate(baby.birth_date)}
              </CardDescription>
            </CardHeader>
            <CardContent>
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
