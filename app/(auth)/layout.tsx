import Link from "next/link";
import { HeroIllustration } from "@/components/brand/hero-illustration";
import { Logo } from "@/components/brand/logo";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-8">
      <div className="grid w-full max-w-5xl items-center gap-8 lg:grid-cols-[1fr_440px] lg:gap-12">
        <section className="text-center lg:text-left">
          <Logo className="mb-6 justify-center lg:justify-start" />
          <HeroIllustration className="max-w-[200px] lg:mx-0 lg:max-w-[300px]" />
          <p className="mt-6 text-[26px] leading-tight font-extrabold tracking-tight lg:text-4xl">Le suivi de bébé, à deux.</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground lg:mx-0 lg:text-base">
            Repas, sommeil, couches, stocks et rendez-vous : tout est partagé en direct entre les parents. Gratuit.
          </p>
        </section>
        <div className="w-full">
          {children}
          <p className="mt-6 text-center text-xs text-muted-foreground">
            Application de démonstration : n&apos;y enregistrez aucune donnée médicale réelle.
          </p>
          <nav aria-label="Pages légales" className="mt-2 flex justify-center gap-4 text-xs">
            <Link href="/confidentialite" className="font-medium text-sage-strong hover:underline">
              Confidentialité
            </Link>
            <Link href="/mentions-legales" className="font-medium text-sage-strong hover:underline">
              Mentions légales
            </Link>
          </nav>
        </div>
      </div>
    </main>
  );
}
