import Link from "next/link";
import { cn } from "@/lib/utils";

/** Filtres en liens (fonctionnent sans JavaScript, partageables par l'adresse). */
export function ChipLinks({
  label,
  items,
}: {
  label: string;
  items: { href: string; label: string; active: boolean; hint?: string }[];
}) {
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-2">
      <span className="mr-1 text-xs font-semibold text-muted-foreground">{label}</span>
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          scroll={false}
          aria-current={i.active ? "page" : undefined}
          className={cn(
            "inline-flex min-h-11 items-center gap-1.5 rounded-full border bg-white/80 px-3 text-sm font-medium",
            i.active ? "border-sage-strong bg-sage-soft text-foreground" : "text-muted-foreground hover:bg-muted",
          )}
        >
          {i.label}
          {i.hint && <span className="rounded-md bg-sage px-1.5 text-[11px] font-semibold text-ink">{i.hint}</span>}
        </Link>
      ))}
    </nav>
  );
}

/** Rappel affiché quand des données fictives sont présentes. */
export function DemoNotice({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <p className="mb-4 rounded-xl bg-sand px-3 py-2 text-xs text-ink">
      Prix et offres <strong>fictifs de démonstration</strong> : ils ne correspondent à aucune enseigne réelle.
    </p>
  );
}

/** Onglets Couches / Équipements / Essentiels du comparateur. */
export function ComparatorTabs({ current }: { current: "couches" | "equipements" | "essentiels" }) {
  const tabs = [
    { key: "couches", href: "/comparateur", label: "Couches" },
    { key: "equipements", href: "/comparateur/equipements", label: "Équipements" },
    { key: "essentiels", href: "/comparateur/essentiels", label: "Essentiels 0-2 ans" },
  ] as const;
  return (
    <nav aria-label="Comparateur" className="mb-5 inline-flex rounded-full glass ring-1 ring-white/70 p-1">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === current ? "page" : undefined}
          className={cn(
            "rounded-full px-4 py-2.5 text-sm font-semibold text-muted-foreground",
            t.key === current && "bg-primary text-primary-foreground shadow-sm",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
