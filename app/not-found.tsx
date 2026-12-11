import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page introuvable" };

/** Page 404, aussi utilisée pour les pages réservées (administration) : on ne révèle pas leur existence. */
export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-[60vh] max-w-md place-content-center gap-4 p-6 text-center">
      <p className="text-sm font-semibold text-sage-strong">Erreur 404</p>
      <h1 className="text-2xl font-bold tracking-tight">Page introuvable</h1>
      <p className="text-sm text-muted-foreground">Cette page n&apos;existe pas, ou vous n&apos;y avez pas accès.</p>
      <Link href="/tableau-de-bord" className={buttonVariants({ className: "justify-self-center" })}>
        Retour au tableau de bord
      </Link>
    </main>
  );
}
