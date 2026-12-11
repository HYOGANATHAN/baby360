import type { Metadata } from "next";
import { ClockIcon } from "lucide-react";
import { ChipLinks, DemoNotice } from "@/components/catalog/chip-links";
import { FavoriteButton } from "@/components/catalog/favorite-button";
import { MerchantLink } from "@/components/catalog/offer-bits";
import { PageHeader } from "@/components/layout/page-header";
import { formatEuro } from "@/lib/catalog/pricing";
import {
  PROMO_CATEGORIES,
  PROMO_SORTS,
  type PromoSort,
  daysLeft,
  expiryLabel,
  formatDiscount,
  isCurrent,
  isPromoCategory,
  isPromoSort,
  sortPromotions,
} from "@/lib/catalog/promotions";
import { getFavoriteIds, getPromotions } from "@/lib/catalog/queries";
import { parisDayKey } from "@/lib/time";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Promotions" };

export default async function PromotionsPage({ searchParams }: PageProps<"/promotions">) {
  const [params, all, favorites] = await Promise.all([searchParams, getPromotions(), getFavoriteIds()]);
  const todayKey = parisDayKey(new Date());
  // La base masque déjà les promotions hors période ; on refait le contrôle à l'heure de Paris.
  const current = all.filter((p) => p.is_active && isCurrent(p, todayKey));

  const category = isPromoCategory(params.categorie) ? params.categorie : null;
  const retailers = [...new Map(current.flatMap((p) => (p.retailer ? [[p.retailer.id, p.retailer.name] as const] : []))).entries()]
    .sort((a, b) => a[1].localeCompare(b[1], "fr"));
  const retailer = retailers.some(([id]) => id === params.enseigne) ? (params.enseigne as string) : null;
  const sort: PromoSort = isPromoSort(params.tri) ? params.tri : "fin";
  const favOnly = params.favoris === "1";

  const list = sortPromotions(
    current.filter(
      (p) =>
        (!category || p.category === category) &&
        (!retailer || p.retailer?.id === retailer) &&
        (!favOnly || favorites.promotions.has(p.id)),
    ),
    sort,
  );

  const href = (change: Record<string, string | null>) => {
    const q = new URLSearchParams();
    const next = { categorie: category, enseigne: retailer, tri: sort === "fin" ? null : sort, favoris: favOnly ? "1" : null, ...change };
    for (const [k, v] of Object.entries(next)) if (v) q.set(k, v);
    const s = q.toString();
    return s ? `/promotions?${s}` : "/promotions";
  };
  const categoriesPresent = (Object.keys(PROMO_CATEGORIES) as (keyof typeof PROMO_CATEGORIES)[]).filter((c) =>
    current.some((p) => p.category === c),
  );

  return (
    <>
      <PageHeader title="Promotions" description="Offres en cours ; elles disparaissent d'elles-mêmes à leur date de fin." />
      <DemoNotice show={current.some((p) => p.is_demo)} />

      <div className="mb-5 grid gap-3">
        <ChipLinks
          label="Catégorie"
          items={[
            { href: href({ categorie: null }), label: "Toutes", active: !category },
            ...categoriesPresent.map((c) => ({ href: href({ categorie: c }), label: PROMO_CATEGORIES[c], active: category === c })),
          ]}
        />
        {retailers.length > 1 && (
          <ChipLinks
            label="Enseigne"
            items={[
              { href: href({ enseigne: null }), label: "Toutes", active: !retailer },
              ...retailers.map(([id, name]) => ({ href: href({ enseigne: id }), label: name, active: retailer === id })),
            ]}
          />
        )}
        <ChipLinks
          label="Trier par"
          items={(Object.keys(PROMO_SORTS) as PromoSort[]).map((s) => ({
            href: href({ tri: s === "fin" ? null : s }),
            label: PROMO_SORTS[s],
            active: s === sort,
          }))}
        />
        <ChipLinks
          label="Afficher"
          items={[
            { href: href({ favoris: null }), label: "Toutes les offres", active: !favOnly },
            { href: href({ favoris: "1" }), label: "Mes favoris", active: favOnly },
          ]}
        />
      </div>

      <h2 className="mb-3 text-sm font-semibold text-muted-foreground" aria-live="polite">
        {list.length} promotion{list.length > 1 ? "s" : ""} en cours
      </h2>
      {list.length === 0 ? (
        <p className="rounded-[28px] glass ring-1 ring-white/70 p-6 text-sm text-muted-foreground">
          {favOnly ? "Aucune promotion en favori pour ces critères." : "Aucune promotion en cours pour ces critères."}
        </p>
      ) : (
        <ul aria-label="Promotions" className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map((p) => {
            const soon = daysLeft(p.ends_on, todayKey) <= 2;
            return (
              <li key={p.id}>
                <article aria-label={p.title} className="flex h-full flex-col rounded-[28px] glass ring-1 ring-white/70 p-4 shadow-xs">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-muted-foreground">
                        {p.retailer?.name} · {PROMO_CATEGORIES[p.category as keyof typeof PROMO_CATEGORIES] ?? p.category}
                      </p>
                      <h3 className="font-semibold leading-snug">{p.title}</h3>
                    </div>
                    <FavoriteButton target="promotion" id={p.id} label={p.title} initial={favorites.promotions.has(p.id)} />
                  </div>
                  <p className="mt-2 flex flex-wrap items-baseline gap-2">
                    <span className="text-2xl font-bold tracking-tight">{formatEuro(p.promo_price_eur)}</span>
                    <s className="text-sm text-muted-foreground">
                      <span className="sr-only">au lieu de </span>
                      {formatEuro(p.original_price_eur)}
                    </s>
                    <span className="rounded-md bg-blush px-2 py-0.5 text-xs font-bold text-ink">{formatDiscount(p.discount_pct)}</span>
                  </p>
                  {p.conditions && <p className="mt-1 text-xs text-muted-foreground">{p.conditions}</p>}
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium",
                        soon ? "bg-warn-soft text-ink" : "bg-muted text-muted-foreground",
                      )}
                    >
                      <ClockIcon aria-hidden className="size-3.5" />
                      {expiryLabel(p.ends_on, todayKey)}
                    </span>
                    <MerchantLink href={p.merchant_url} label="Voir l'offre" />
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
