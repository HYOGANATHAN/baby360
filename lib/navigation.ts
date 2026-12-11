import {
  BabyIcon,
  CalendarDaysIcon,
  ChartColumnIcon,
  HeartPulseIcon,
  HouseIcon,
  PackageIcon,
  ScaleIcon,
  SettingsIcon,
  ShoppingBagIcon,
  TagIcon,
  UsersIcon,
  WalletIcon,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Phase du plan de développement où l'écran devient fonctionnel. */
  phase: number;
};

/** Menu latéral (ordinateur) — 11 entrées. */
export const NAV_ITEMS: NavItem[] = [
  { href: "/tableau-de-bord", label: "Tableau de bord", icon: HouseIcon, phase: 1 },
  { href: "/suivi", label: "Suivi bébé", icon: BabyIcon, phase: 2 },
  { href: "/statistiques", label: "Statistiques", icon: ChartColumnIcon, phase: 2 },
  { href: "/sante", label: "Santé et documents", icon: HeartPulseIcon, phase: 5 },
  { href: "/comparateur", label: "Comparateur", icon: ScaleIcon, phase: 3 },
  { href: "/promotions", label: "Promotions", icon: TagIcon, phase: 3 },
  { href: "/stocks", label: "Stocks", icon: PackageIcon, phase: 4 },
  { href: "/budget", label: "Budget", icon: WalletIcon, phase: 4 },
  { href: "/calendrier", label: "Calendrier", icon: CalendarDaysIcon, phase: 5 },
  { href: "/famille", label: "Famille", icon: UsersIcon, phase: 5 },
  { href: "/parametres", label: "Paramètres", icon: SettingsIcon, phase: 1 },
];

/** Barre inférieure (mobile) — 5 espaces ; les écrans secondaires y sont rattachés. */
export const MOBILE_SECTIONS: { label: string; icon: LucideIcon; routes: string[] }[] = [
  { label: "Accueil", icon: HouseIcon, routes: ["/tableau-de-bord", "/bebe"] },
  { label: "Suivi", icon: BabyIcon, routes: ["/suivi", "/statistiques"] },
  { label: "Achats", icon: ShoppingBagIcon, routes: ["/comparateur", "/promotions", "/stocks", "/budget"] },
  { label: "Santé", icon: HeartPulseIcon, routes: ["/sante"] },
  { label: "Famille", icon: UsersIcon, routes: ["/famille", "/calendrier", "/parametres"] },
];

export function findNavItem(pathname: string): NavItem | undefined {
  return NAV_ITEMS.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
}

export function findMobileSection(pathname: string) {
  return MOBILE_SECTIONS.find((section) =>
    section.routes.some((route) => pathname === route || pathname.startsWith(`${route}/`)),
  );
}
