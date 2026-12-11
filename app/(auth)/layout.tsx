import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="grid min-h-dvh place-items-center bg-[radial-gradient(circle_at_15%_10%,var(--sky)_0,transparent_45%),radial-gradient(circle_at_85%_90%,var(--blush)_0,transparent_40%)] px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <Logo />
        </div>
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
    </main>
  );
}
