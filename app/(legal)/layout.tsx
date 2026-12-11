import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export default function LegalLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh bg-background">
      <header className="bg-white/50 backdrop-blur-xl">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3">
          <Logo />
          <Link href="/" className="text-sm font-semibold text-sage-strong hover:underline">
            Retour à l&apos;application
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8">
        <article className="legal grid gap-4 text-sm leading-relaxed [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:mt-4 [&_h2]:text-lg [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc [&_ul]:grid [&_ul]:gap-1">
          {children}
        </article>
        <nav aria-label="Pages légales" className="mt-10 flex gap-4 border-t pt-4 text-sm">
          <Link href="/confidentialite" className="font-semibold text-sage-strong hover:underline">
            Confidentialité
          </Link>
          <Link href="/mentions-legales" className="font-semibold text-sage-strong hover:underline">
            Mentions légales
          </Link>
        </nav>
      </main>
    </div>
  );
}
