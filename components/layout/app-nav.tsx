"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { MOBILE_SECTIONS, NAV_ITEMS, findMobileSection, findNavItem } from "@/lib/navigation";

/**
 * Les écrans prévus dans une phase ultérieure apparaissent dans le menu, mais
 * sans lien : ils sont marqués « Bientôt » plutôt que d'ouvrir une page vide.
 */
const isAvailable = (phase: number, availablePhase: number) => phase <= availablePhase;

export function SideNav({ availablePhase, isAdmin }: { availablePhase: number; isAdmin: boolean }) {
  const pathname = usePathname();
  const active = findNavItem(pathname)?.href;
  return (
    <nav aria-label="Navigation principale" className="grid gap-0.5">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        if (!isAvailable(item.phase, availablePhase)) {
          return (
            <span
              key={item.href}
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-muted-foreground/70"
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
              "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-muted",
              active === item.href && "bg-sidebar-accent font-semibold text-sidebar-accent-foreground hover:bg-sidebar-accent",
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
            "mt-2 flex items-center gap-3 rounded-xl border border-dashed px-3 py-2.5 text-sm font-medium hover:bg-muted",
            pathname.startsWith("/admin") && "bg-lavender",
          )}
        >
          Administration
        </Link>
      )}
    </nav>
  );
}

export function BottomNav({ availablePhase }: { availablePhase: number }) {
  const pathname = usePathname();
  const current = findMobileSection(pathname)?.label;
  return (
    <nav
      aria-label="Navigation principale"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      {MOBILE_SECTIONS.map((section) => {
        const Icon = section.icon;
        const target = section.routes
          .map((route) => NAV_ITEMS.find((item) => item.href === route))
          .find((item) => item && isAvailable(item.phase, availablePhase));
        const content = (
          <>
            <Icon className="size-[22px]" aria-hidden />
            <span>{section.label}</span>
          </>
        );
        const base = "flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold";
        if (!target) {
          return (
            <span key={section.label} className={cn(base, "text-muted-foreground/50")} aria-disabled="true" title="Bientôt">
              {content}
            </span>
          );
        }
        return (
          <Link
            key={section.label}
            href={target.href}
            aria-current={current === section.label ? "page" : undefined}
            className={cn(base, current === section.label ? "text-sage-strong" : "text-muted-foreground")}
          >
            {content}
          </Link>
        );
      })}
    </nav>
  );
}
