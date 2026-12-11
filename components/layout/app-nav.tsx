"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { type Area, areaForPath } from "@/lib/household/roles";
import { MOBILE_SECTIONS, NAV_ITEMS, findMobileSection, findNavItem } from "@/lib/navigation";

/** Rubrique ouverte au membre : sans le domaine (ex. santé coupée), elle n'apparaît pas. */
const isAllowed = (href: string, allowed: readonly Area[]) => {
  const area = areaForPath(href);
  return area === null || allowed.includes(area);
};

/**
 * Les écrans prévus dans une phase ultérieure apparaissent dans le menu, mais
 * sans lien : ils sont marqués « Bientôt » plutôt que d'ouvrir une page vide.
 */
const isAvailable = (phase: number, availablePhase: number) => phase <= availablePhase;

export function SideNav({ availablePhase, isAdmin, allowed }: { availablePhase: number; isAdmin: boolean; allowed: readonly Area[] }) {
  const pathname = usePathname();
  const active = findNavItem(pathname)?.href;
  return (
    <nav aria-label="Navigation principale" className="grid gap-0.5">
      {NAV_ITEMS.filter((item) => isAllowed(item.href, allowed)).map((item) => {
        const Icon = item.icon;
        if (!isAvailable(item.phase, availablePhase)) {
          return (
            <span
              key={item.href}
              className="flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm text-muted-foreground/70"
              title={`Disponible en phase ${item.phase}`}
            >
              <Icon className="size-[18px]" aria-hidden />
              <span className="flex-1">{item.label}</span>
              <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">Bientôt</span>
            </span>
          );
        }
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active === item.href ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-white/80",
              active === item.href && "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[0_6px_16px_rgb(30_42_46/0.22)] hover:bg-sidebar-accent",
            )}
          >
            <Icon className="size-[18px]" aria-hidden />
            {item.label}
          </Link>
        );
      })}
      {isAdmin && (
        <Link
          href="/admin"
          aria-current={pathname.startsWith("/admin") ? "page" : undefined}
          className={cn(
            "mt-2 flex items-center gap-3 rounded-2xl border border-dashed px-3 py-2.5 text-sm font-medium hover:bg-white/80",
            pathname.startsWith("/admin") && "bg-lavender",
          )}
        >
          Administration
        </Link>
      )}
    </nav>
  );
}

/**
 * Menu mobile flottant (pilule en verre) : la rubrique active devient une
 * pastille sombre avec son nom ; les autres n'affichent que l'icône (leur nom
 * reste lu par les lecteurs d'écran).
 */
export function BottomNav({ availablePhase, allowed }: { availablePhase: number; allowed: readonly Area[] }) {
  const pathname = usePathname();
  const current = findMobileSection(pathname)?.label;
  return (
    <nav
      aria-label="Navigation principale"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[calc(env(safe-area-inset-bottom)+12px)] lg:hidden"
    >
      <div className="glass pointer-events-auto flex items-center gap-1 rounded-full p-1.5 ring-1 ring-white/80">
        {MOBILE_SECTIONS.filter((section) => section.routes.some((route) => isAllowed(route, allowed))).map((section) => {
          const Icon = section.icon;
          const target = section.routes
            .filter((route) => isAllowed(route, allowed))
            .map((route) => NAV_ITEMS.find((item) => item.href === route))
            .find((item) => item && isAvailable(item.phase, availablePhase));
          const active = current === section.label;
          const base = "flex h-12 items-center justify-center gap-2 rounded-full text-sm font-semibold transition-all";
          const content = (
            <>
              <Icon className="size-[22px] shrink-0" aria-hidden />
              <span className={active ? "pr-1" : "sr-only"}>{section.label}</span>
            </>
          );
          if (!target) {
            return (
              <span key={section.label} className={cn(base, "w-12 text-muted-foreground/50")} aria-disabled="true" title="Bientôt">
                {content}
              </span>
            );
          }
          return (
            <Link
              key={section.label}
              href={target.href}
              title={section.label}
              aria-current={active ? "page" : undefined}
              className={cn(
                base,
                active ? "bg-ink px-4 text-white shadow-[0_6px_16px_rgb(30_42_46/0.3)]" : "w-12 text-muted-foreground hover:bg-white/80 hover:text-ink",
              )}
            >
              {content}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
