import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getSupabaseEnv } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Configuration requise" };

/** Affichée tant que Supabase n'est pas configuré : aucune connexion n'est simulée. */
export default function ConfigurationPage() {
  if (getSupabaseEnv()) redirect("/");
  return (
    <main className="mx-auto grid min-h-dvh max-w-2xl content-center gap-6 px-4 py-10">
      <Logo />
      <Card>
        <CardHeader>
          <CardTitle as="h1" className="text-xl">Supabase n&apos;est pas encore configuré</CardTitle>
          <CardDescription>
            L&apos;application a besoin d&apos;une base Supabase pour fonctionner. Aucune donnée n&apos;est simulée.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm leading-relaxed">
          <ol className="grid list-decimal gap-3 pl-5">
            <li>
              <strong>En local (gratuit, Docker)</strong> : <code className="rounded bg-muted px-1.5 py-0.5">npx supabase start</code> puis{" "}
              <code className="rounded bg-muted px-1.5 py-0.5">npx supabase db reset</code> pour appliquer les migrations.
            </li>
            <li>
              <strong>Ou en ligne</strong> : créez un projet sur l&apos;offre gratuite de Supabase et appliquez les fichiers de{" "}
              <code className="rounded bg-muted px-1.5 py-0.5">supabase/migrations</code>.
            </li>
            <li>
              Copiez <code className="rounded bg-muted px-1.5 py-0.5">.env.example</code> en{" "}
              <code className="rounded bg-muted px-1.5 py-0.5">.env.local</code> et renseignez l&apos;URL du projet et la clé
              publiable (jamais la clé secrète).
            </li>
            <li>Redémarrez le serveur de développement.</li>
          </ol>
          <p className="text-muted-foreground">Le détail est dans le fichier README.md du projet.</p>
        </CardContent>
      </Card>
    </main>
  );
}
