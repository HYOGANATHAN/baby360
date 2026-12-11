import Link from "next/link";
import { cn } from "@/lib/utils";

const SECTIONS = [
  { key: "accueil", href: "/admin", label: "Vue d'ensemble" },
  { key: "produits", href: "/admin/produits", label: "Produits et offres" },
  { key: "promotions", href: "/admin/promotions", label: "Promotions" },
  { key: "marques", href: "/admin/marques", label: "Marques et enseignes" },
  { key: "utilisateurs", href: "/admin/utilisateurs", label: "Utilisateurs" },
  { key: "donnees", href: "/admin/donnees", label: "Données" },
] as const;

export function AdminNav({ current }: { current: (typeof SECTIONS)[number]["key"] }) {
  return (
    <nav aria-label="Administration" className="mb-5 flex flex-wrap gap-1 rounded-full glass ring-1 ring-white/70 p-1">
      {SECTIONS.map((s) => (
        <Link
          key={s.key}
          href={s.href}
          aria-current={s.key === current ? "page" : undefined}
          className={cn(
            "rounded-full px-3 py-2.5 text-sm font-semibold text-muted-foreground",
            s.key === current && "bg-primary text-primary-foreground shadow-sm",
          )}
        >
          {s.label}
        </Link>
      ))}
    </nav>
  );
}

/** Pastille d'état texte + couleur. */
export function StatusPill({ tone, children }: { tone: "ok" | "warn" | "low" | "muted"; children: React.ReactNode }) {
  const cls = { ok: "bg-ok-soft", warn: "bg-warn-soft", low: "bg-low-soft", muted: "bg-muted text-muted-foreground" }[tone];
  return <span className={cn("inline-flex rounded-md px-2 py-0.5 text-xs font-medium text-ink", cls)}>{children}</span>;
}
