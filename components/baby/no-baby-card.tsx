import Link from "next/link";
import { BabyIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

/** Affiché tant qu'aucun profil bébé n'existe dans le foyer. */
export function NoBabyCard() {
  return (
    <Card className="mx-auto max-w-lg text-center">
      <CardContent className="grid justify-items-center gap-4 py-6">
        <span className="grid size-16 place-items-center rounded-3xl bg-blush text-[#8a3a58]" aria-hidden>
          <BabyIcon className="size-8" />
        </span>
        <h1 className="text-xl font-bold">Commençons par votre bébé</h1>
        <p className="text-sm text-muted-foreground">Ajoutez son prénom et sa date de naissance pour démarrer le suivi.</p>
        <Link href="/bebe" className={buttonVariants({ size: "lg" })}>
          Ajouter mon bébé
        </Link>
      </CardContent>
    </Card>
  );
}
