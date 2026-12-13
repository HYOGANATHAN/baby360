import type { Metadata } from "next";
import { WifiOffIcon } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { RetryButton } from "@/components/pwa/retry-button";

export const metadata: Metadata = { title: "Hors ligne" };

/**
 * Page affichée par le service worker quand une page ne peut pas être chargée
 * faute de réseau. Statique et publique : elle ne contient aucune donnée.
 */
export default function OfflinePage() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-6 px-6 py-10 text-center">
      <Logo className="justify-self-center" />
      <span className="grid size-16 place-items-center justify-self-center rounded-3xl bg-sage-soft text-sage-strong" aria-hidden>
        <WifiOffIcon className="size-8" />
      </span>
      <div className="grid gap-2">
        <h1 className="text-2xl font-extrabold tracking-tight">Pas de connexion</h1>
        <p className="text-muted-foreground">
          Baby 360 a besoin d&apos;Internet pour afficher et enregistrer le suivi de bébé. Vérifiez le Wi-Fi ou les données mobiles, puis réessayez.
        </p>
      </div>
      <RetryButton />
    </main>
  );
}
