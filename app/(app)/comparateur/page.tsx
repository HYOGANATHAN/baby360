import type { Metadata } from "next";
import { ChipLinks, ComparatorTabs, DemoNotice } from "@/components/catalog/chip-links";
import { DiaperCard } from "@/components/catalog/diaper-card";
import { PageHeader } from "@/components/layout/page-header";
import { getCurrentBaby } from "@/lib/auth/dal";
import { DIAPER_SIZES, type PriceSort, bestOffer, isDiaperSize, sortProducts, suggestSizes } from "@/lib/catalog/pricing";
import { getCatalogProducts, getFavoriteIds, getLatestWeight } from "@/lib/catalog/queries";

export const metadata: Metadata = { title: "Comparateur de couches" };

const SORTS: Record<string, { sort: PriceSort; label: string }> = {
  couche: { sort: "unit", label: "Prix par couche" },
  livre: { sort: "delivered", label: "Prix livré par couche" },
};

export default async function DiaperComparatorPage({ searchParams }: PageProps<"/comparateur">) {
  const [params, baby, favorites, products] = await Promise.all([
    searchParams,
    getCurrentBaby(),
    getFavoriteIds(),
    getCatalogProducts({ kind: "diapers" }),
  ]);
  const size = isDiaperSize(params.taille) ? params.taille : null;
  const sortKey = typeof params.tri === "string" && params.tri in SORTS ? params.tri : "couche";
  const sort = SORTS[sortKey].sort;
  const favOnly = params.favoris === "1";

  const weight = baby ? await getLatestWeight(baby) : null;
  const suggested = suggestSizes(weight, products);
  const sizesInCatalog = DIAPER_SIZES.filter((s) => products.some((p) => p.size_label === s));

  const list = sortProducts(
    products.filter((p) => (!size || p.size_label === size) && (!favOnly || favorites.products.has(p.id))),
    sort,
  );
  // « Le moins cher » n'a de sens qu'à taille égale.
  const cheapestId = size && list[0] && bestOffer(list[0].offers, list[0].units_per_pack, sort) ? list[0].id : null;

  const href = (change: Record<string, string | null>) => {
    const q = new URLSearchParams();
    const next = { taille: size, tri: sortKey === "couche" ? null : sortKey, favoris: favOnly ? "1" : null, ...change };
    for (const [k, v] of Object.entries(next)) if (v) q.set(k, v);
    const s = q.toString();
    return s ? `/comparateur?${s}` : "/comparateur";
  };

  return (
    <>
      <PageHeader title="Comparateur de couches" description="Le vrai prix par couche, livraison comprise, à taille égale." />
      <ComparatorTabs current="couches" />
      <DemoNotice show={products.some((p) => p.is_demo || p.offers.some((o) => o.is_demo))} />

      {baby && suggested.length > 0 && (
        <p className="mb-4 text-sm">
          Pour {baby.first_name} ({weight!.toLocaleString("fr-FR")} kg), taille{suggested.length > 1 ? "s" : ""} conseillée
          {suggested.length > 1 ? "s" : ""} : <strong>{suggested.join(", ")}</strong>. Vérifiez le poids indiqué sur le
          paquet : les plages varient selon les marques.
        </p>
      )}

      <div className="mb-5 grid gap-3">
        <ChipLinks
          label="Taille"
          items={[
            { href: href({ taille: null }), label: "Toutes", active: !size },
            ...sizesInCatalog.map((s) => ({
              href: href({ taille: s }),
              label: s,
              active: size === s,
              hint: suggested.includes(s) ? "conseillée" : undefined,
            })),
          ]}
        />
        <ChipLinks
          label="Trier par"
          items={Object.entries(SORTS).map(([key, s]) => ({
            href: href({ tri: key === "couche" ? null : key }),
            label: s.label,
            active: key === sortKey,
          }))}
        />
        <ChipLinks
          label="Afficher"
          items={[
            { href: href({ favoris: null }), label: "Tous les produits", active: !favOnly },
            { href: href({ favoris: "1" }), label: "Mes favoris", active: favOnly },
          ]}
        />
      </div>

      <h2 className="mb-3 text-sm font-semibold text-muted-foreground" aria-live="polite">
        {list.length} produit{list.length > 1 ? "s" : ""}
        {size ? ` en ${size}` : ""}
        {!size && list.length > 1 ? " — choisissez une taille pour comparer à égalité" : ""}
      </h2>
      {list.length === 0 ? (
        <p className="rounded-[28px] glass ring-1 ring-white/70 p-6 text-sm text-muted-foreground">
          {favOnly ? "Aucun favori pour ces critères. Touchez le cœur d'un produit pour le retrouver ici." : "Aucun produit pour ces critères."}
        </p>
      ) : (
        <ol aria-label="Produits" className="grid gap-3">
          {list.map((p) => (
            <li key={p.id}>
              <DiaperCard product={p} sort={sort} favorite={favorites.products.has(p.id)} cheapest={p.id === cheapestId} />
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
