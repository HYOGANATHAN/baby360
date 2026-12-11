import type { Metadata } from "next";
import { ShieldCheckIcon } from "lucide-react";
import { ChipLinks, ComparatorTabs, DemoNotice } from "@/components/catalog/chip-links";
import { FavoriteButton } from "@/components/catalog/favorite-button";
import { AvailabilityBadge, MerchantLink, PackPrice } from "@/components/catalog/offer-bits";
import { PageHeader } from "@/components/layout/page-header";
import { bestOffer, deliveredPrice, formatEuro } from "@/lib/catalog/pricing";
import { getCatalogProducts, getCategories, getFavoriteIds } from "@/lib/catalog/queries";

export const metadata: Metadata = { title: "Comparateur d'équipements" };

/** Normes à vérifier, données à titre d'exemple (liste non exhaustive). */
const SAFETY_HINTS: Record<string, string> = {
  "sieges-auto": "règlement R129 (i-Size), taille et poids de l'enfant, compatibilité avec votre véhicule (Isofix, jambe de force)",
  poussettes: "norme EN 1888, freins, harnais 5 points, âge minimum de l'assise",
  "lits-bebe": "norme EN 716, écartement des barreaux, matelas adapté aux dimensions du lit",
  "chaises-hautes": "norme EN 14988, harnais, stabilité, âge minimum",
  "porte-bebes": "norme EN 13209, position physiologique, poids admis",
};

export default async function EquipmentComparatorPage({ searchParams }: PageProps<"/comparateur/equipements">) {
  const [params, categories, favorites, products] = await Promise.all([
    searchParams,
    getCategories(),
    getFavoriteIds(),
    getCatalogProducts({ kind: "equipment" }),
  ]);
  const equipment = categories.filter((c) => c.kind === "equipment");
  const category = equipment.find((c) => c.slug === params.categorie) ?? equipment[0];
  const favOnly = params.favoris === "1";
  const list = products
    .filter((p) => p.category.slug === category?.slug && (!favOnly || favorites.products.has(p.id)))
    // Classement alphabétique : pour la sécurité, le prix ne décide pas seul.
    .sort((a, b) => `${a.brand?.name} ${a.name}`.localeCompare(`${b.brand?.name} ${b.name}`, "fr"));

  const keys: string[] = [];
  for (const p of list) for (const a of p.attributes) if (!keys.includes(a.key)) keys.push(a.key);
  const href = (slug: string | undefined, fav: boolean) =>
    `/comparateur/equipements?categorie=${slug ?? ""}${fav ? "&favoris=1" : ""}`;

  return (
    <>
      <PageHeader title="Comparateur d'équipements" description="Caractéristiques et prix côte à côte." />
      <ComparatorTabs current="equipements" />
      <DemoNotice show={products.some((p) => p.is_demo)} />

      <div className="mb-5 grid gap-3">
        <ChipLinks
          label="Catégorie"
          items={equipment.map((c) => ({
            href: href(c.slug, favOnly),
            label: c.name,
            active: c.slug === category?.slug,
            hint: String(products.filter((p) => p.category.slug === c.slug).length),
          }))}
        />
        <ChipLinks
          label="Afficher"
          items={[
            { href: href(category?.slug, false), label: "Tous les produits", active: !favOnly },
            { href: href(category?.slug, true), label: "Mes favoris", active: favOnly },
          ]}
        />
      </div>

      {category?.is_safety_critical && (
        <div role="note" className="mb-5 flex gap-3 rounded-2xl border border-sage bg-sage-soft p-4 text-sm">
          <ShieldCheckIcon aria-hidden className="mt-0.5 size-5 shrink-0 text-sage-strong" />
          <p>
            <strong>Équipement de sécurité : classé par ordre alphabétique, pas par prix.</strong> Avant d&apos;acheter,
            vérifiez par exemple : {SAFETY_HINTS[category.slug] ?? "la norme applicable et les limites d'âge et de poids"}.
            Les caractéristiques affichées viennent du catalogue et ne remplacent pas la notice du fabricant.
          </p>
        </div>
      )}

      <h2 className="mb-3 text-sm font-semibold text-muted-foreground">
        {list.length} produit{list.length > 1 ? "s" : ""} · {category?.name}
      </h2>

      {list.length === 0 ? (
        <p className="rounded-[28px] glass ring-1 ring-white/70 p-6 text-sm text-muted-foreground">
          {favOnly ? "Aucun favori dans cette catégorie." : "Aucun produit dans cette catégorie pour le moment."}
        </p>
      ) : (
        <div className="relative overflow-x-auto rounded-[28px] glass ring-1 ring-white/70">
          <table className="w-full min-w-[560px] text-left text-sm">
            <caption className="sr-only">Comparaison : {category?.name}</caption>
            <thead>
              <tr className="border-b align-top">
                <th scope="col" className="sticky left-0 w-36 bg-white p-3 text-xs font-medium text-muted-foreground">
                  Produit
                </th>
                {list.map((p) => (
                  <th key={p.id} scope="col" className="min-w-44 p-3 align-top">
                    <div className="flex items-start justify-between gap-1">
                      <div>
                        <p className="text-xs font-semibold text-muted-foreground">{p.brand?.name}</p>
                        <p className="font-semibold">{p.name}</p>
                      </div>
                      <FavoriteButton
                        target="product"
                        id={p.id}
                        label={`${p.brand?.name ?? ""} ${p.name}`.trim()}
                        initial={favorites.products.has(p.id)}
                      />
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {keys.map((key) => (
                <tr key={key} className="border-b">
                  <th scope="row" className="sticky left-0 bg-white p-3 text-xs font-medium text-muted-foreground">
                    {key}
                  </th>
                  {list.map((p) => {
                    const a = p.attributes.find((x) => x.key === key);
                    return (
                      <td key={p.id} className="p-3">
                        {a ? `${a.value}${a.unit ? ` ${a.unit}` : ""}` : <span className="text-muted-foreground">non renseigné</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr className="align-top">
                <th scope="row" className="sticky left-0 bg-white p-3 text-xs font-medium text-muted-foreground">
                  Meilleur prix
                </th>
                {list.map((p) => {
                  const best = bestOffer(p.offers, 1, "unit");
                  const delivered = best ? deliveredPrice(best) : null;
                  return (
                    <td key={p.id} className="p-3">
                      {best ? (
                        <div className="grid justify-items-start gap-1">
                          <p>
                            <PackPrice price={best.price_eur} promo={best.promo_price_eur} />
                          </p>
                          <p className="text-xs text-muted-foreground">
                            chez {best.retailer?.name} ·{" "}
                            {delivered === null ? "livraison non renseignée" : `${formatEuro(delivered)} livré`}
                          </p>
                          <AvailabilityBadge value={best.availability} />
                          <MerchantLink href={best.merchant_url} label="Voir l'offre" />
                        </div>
                      ) : (
                        <span className="text-muted-foreground">Aucune offre</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
