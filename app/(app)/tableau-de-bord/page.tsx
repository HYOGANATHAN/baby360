import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2Icon, CircleDashedIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getAppContext } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Tableau de bord" };

const ROADMAP = [
  { phase: 1, label: "Compte, foyer partagé, sécurité et base de données", done: true },
  { phase: 2, label: "Profil bébé, suivi quotidien, tableau de bord et statistiques", done: false },
  { phase: 3, label: "Comparateur de couches et d'équipements, promotions", done: false },
  { phase: 4, label: "Stocks et budget", done: false },
  { phase: 5, label: "Santé, documents, calendrier et famille", done: false },
  { phase: 6, label: "Tests complets, accessibilité, performance, déploiement", done: false },
];

export default async function DashboardPage({ searchParams }: PageProps<"/tableau-de-bord">) {
  const [{ profile, household, members }, params] = await Promise.all([getAppContext(), searchParams]);
  return (
    <>
      <PageHeader title={`Bonjour ${profile.display_name}`} description={`Foyer « ${household.name} » · ${members.length} parent${members.length > 1 ? "s" : ""}`} />

      {params.motdepasse === "modifie" && (
        <p className="mb-4 rounded-xl bg-ok-soft px-4 py-3 text-sm font-medium text-ok" role="status">
          Votre mot de passe a été modifié.
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card className="bg-[linear-gradient(135deg,var(--sage-soft),var(--sky))]">
          <CardHeader>
            <CardTitle className="text-lg">Votre espace est prêt</CardTitle>
            <CardDescription className="text-ink/75">
              Le compte, le foyer et la sécurité des données sont en place. Le suivi de bébé arrive dans la prochaine étape du
              développement.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/parametres" className="text-sm font-semibold text-sage-strong hover:underline">
              Personnaliser mon profil et mon foyer →
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Avancement</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="grid gap-2.5">
              {ROADMAP.map((step) => (
                <li key={step.phase} className="flex items-start gap-2.5 text-sm">
                  {step.done ? (
                    <CheckCircle2Icon className="mt-0.5 size-4 shrink-0 text-ok" aria-label="Terminé" />
                  ) : (
                    <CircleDashedIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-label="À venir" />
                  )}
                  <span className={step.done ? "font-medium" : "text-muted-foreground"}>
                    Phase {step.phase} — {step.label}
                  </span>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
