import Link from "next/link";
import { cn } from "@/lib/utils";

/** Onglets en liens entre sous-pages d'un même espace. */
export function SectionTabs({ label, current, tabs }: { label: string; current: string; tabs: { href: string; label: string }[] }) {
  return (
    <nav aria-label={label} className="mb-5 inline-flex rounded-full glass ring-1 ring-white/70 p-1">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.href === current ? "page" : undefined}
          className={cn(
            "rounded-full px-4 py-2.5 text-sm font-semibold text-muted-foreground",
            t.href === current && "bg-primary text-primary-foreground shadow-sm",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export const STOCK_TABS = [
  { href: "/stocks", label: "Stocks" },
  { href: "/stocks/courses", label: "Liste de courses" },
  { href: "/stocks/lait", label: "Lait maternel" },
];

export const HEALTH_TABS = [
  { href: "/sante", label: "Dossier de santé" },
  { href: "/sante/documents", label: "Documents" },
  { href: "/sante/trouver", label: "Trouver un soin" },
];
