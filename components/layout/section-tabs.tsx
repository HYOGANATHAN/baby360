import Link from "next/link";
import { TabsScroller } from "@/components/layout/tabs-scroller";
import { DOC_SECTIONS } from "@/lib/health";
import { cn } from "@/lib/utils";

/** Onglets en liens entre sous-pages d'un même espace. */
export function SectionTabs({ label, current, tabs }: { label: string; current: string; tabs: { href: string; label: string }[] }) {
  return (
    <TabsScroller label={label}>
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.href === current ? "page" : undefined}
          className={cn(
            "shrink-0 rounded-full px-4 py-2.5 text-sm font-semibold whitespace-nowrap text-muted-foreground",
            t.href === current && "bg-primary text-primary-foreground shadow-sm",
          )}
        >
          {t.label}
        </Link>
      ))}
    </TabsScroller>
  );
}

export const STOCK_TABS = [
  { href: "/stocks", label: "Stocks" },
  { href: "/stocks/courses", label: "Liste de courses" },
  { href: "/stocks/lait", label: "Lait maternel" },
];

export const HEALTH_TABS = [
  { href: "/sante", label: "Dossier de santé" },
  ...(["ordonnances", "analyses", "imagerie", "mutuelle", "documents"] as const).map((k) => ({ href: DOC_SECTIONS[k].href, label: DOC_SECTIONS[k].tab })),
  { href: "/sante/trouver", label: "Trouver un soin" },
];
