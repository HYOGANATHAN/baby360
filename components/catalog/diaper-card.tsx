import { FavoriteButton } from "@/components/catalog/favorite-button";
import { AvailabilityBadge, MerchantLink, PackPrice } from "@/components/catalog/offer-bits";
import {
  type PriceSort,
  bestOffer,
  deliveredPrice,
  deliveredUnitPrice,
  formatEuro,
  formatUnitEuro,
  formatWeightRange,
  sortValue,
  unitPrice,
} from "@/lib/catalog/pricing";
import type { CatalogProduct } from "@/lib/catalog/queries";
import { formatDate, parisDayKey } from "@/lib/time";

/** Carte d'un paquet de couches : meilleure offre mise en avant, toutes les offres en tableau. */
export function DiaperCard({
  product: p,
  sort,
  favorite,
  cheapest,
}: {
  product: CatalogProduct;
  sort: PriceSort;
  favorite: boolean;
  cheapest: boolean;
}) {
  const best = bestOffer(p.offers, p.units_per_pack, sort);
  const fullName = [p.brand?.name, p.name, p.range_name].filter(Boolean).join(" · ");
  const unit = best ? sortValue(best, p.units_per_pack, sort) : null;
  const offers = [...p.offers].sort(
    (a, b) => (sortValue(a, p.units_per_pack, sort) ?? Infinity) - (sortValue(b, p.units_per_pack, sort) ?? Infinity),
  );
  const weight = formatWeightRange(p.weight_min_kg, p.weight_max_kg);

  return (
    <article className="rounded-[28px] glass ring-1 ring-white/70 p-4 shadow-xs" aria-label={fullName}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-muted-foreground">{p.brand?.name}</p>
          <h3 className="font-semibold leading-snug">
            {p.name}
            {p.range_name && <span className="font-normal text-muted-foreground"> · {p.range_name}</span>}
          </h3>
          <p className="mt-1 flex flex-wrap gap-1.5 text-xs">
            <span className="rounded-md bg-sky px-2 py-0.5 font-semibold">{p.size_label}</span>
            {weight && <span className="rounded-md bg-muted px-2 py-0.5">{weight}</span>}
            {p.units_per_pack && <span className="rounded-md bg-muted px-2 py-0.5">{p.units_per_pack} couches</span>}
            {cheapest && <span className="rounded-md bg-sage px-2 py-0.5 font-semibold text-ink">Le moins cher par couche</span>}
          </p>
        </div>
        <FavoriteButton target="product" id={p.id} label={fullName} initial={favorite} />
      </div>

      {best ? (
        <div className="mt-3 grid gap-1 sm:grid-cols-[auto_1fr] sm:items-end sm:gap-4">
          <p>
            <span className="text-2xl font-bold tracking-tight">{unit === null ? "—" : formatUnitEuro(unit)}</span>
            <span className="text-sm text-muted-foreground"> / couche{sort === "delivered" ? ", livraison comprise" : ""}</span>
          </p>
          <p className="text-sm">
            Paquet <PackPrice price={best.price_eur} promo={best.promo_price_eur} /> chez {best.retailer?.name}
            {" · "}
            {best.shipping_eur === null
              ? "livraison non renseignée"
              : best.shipping_eur === 0
                ? "livraison offerte"
                : `livraison ${formatEuro(best.shipping_eur)}`}
            {sort === "unit" && deliveredUnitPrice(best, p.units_per_pack) !== null && (
              <> · livré {formatUnitEuro(deliveredUnitPrice(best, p.units_per_pack)!)} / couche</>
            )}
          </p>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">Aucune offre disponible pour le moment.</p>
      )}

      {best && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <AvailabilityBadge value={best.availability} />
          <MerchantLink href={best.merchant_url} label={`Voir chez ${best.retailer?.name ?? "le marchand"}`} />
          <span className="text-xs text-muted-foreground">Prix relevé le {formatDate(parisDayKey(new Date(best.checked_at)))}</span>
        </div>
      )}

      {offers.length > 1 && (
        <details className="mt-2 text-sm">
          <summary className="flex min-h-11 cursor-pointer items-center text-xs font-semibold text-sage-strong">
            Comparer les {offers.length} offres
          </summary>
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-xs tabular-nums">
              <caption className="sr-only">Offres pour {fullName}</caption>
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="py-1.5 pr-3 font-medium">Enseigne</th>
                  <th scope="col" className="py-1.5 pr-3 font-medium">Paquet</th>
                  <th scope="col" className="py-1.5 pr-3 font-medium">Livraison</th>
                  <th scope="col" className="py-1.5 pr-3 font-medium">Par couche</th>
                  <th scope="col" className="py-1.5 pr-3 font-medium">Livré, par couche</th>
                  <th scope="col" className="py-1.5 font-medium">Disponibilité</th>
                </tr>
              </thead>
              <tbody>
                {offers.map((o) => {
                  const u = unitPrice(o, p.units_per_pack);
                  const du = deliveredUnitPrice(o, p.units_per_pack);
                  return (
                    <tr key={o.id} className="border-b last:border-0">
                      <th scope="row" className="py-1.5 pr-3 font-medium">{o.retailer?.name}</th>
                      <td className="py-1.5 pr-3">
                        <PackPrice price={o.price_eur} promo={o.promo_price_eur} />
                      </td>
                      <td className="py-1.5 pr-3">{o.shipping_eur === null ? "non renseignée" : formatEuro(o.shipping_eur)}</td>
                      <td className="py-1.5 pr-3">{u === null ? "—" : formatUnitEuro(u)}</td>
                      <td className="py-1.5 pr-3">{du === null ? "—" : `${formatUnitEuro(du)} (${formatEuro(deliveredPrice(o)!)})`}</td>
                      <td className="py-1.5">
                        <AvailabilityBadge value={o.availability} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </article>
  );
}
