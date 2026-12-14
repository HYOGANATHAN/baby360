import type { Metadata } from "next";
import { ArrowRightIcon, ExternalLinkIcon, ShieldCheckIcon } from "lucide-react";
import Link from "next/link";
import { ChipLinks, ComparatorTabs, DemoNotice } from "@/components/catalog/chip-links";
import { EssentialActions } from "@/components/catalog/essential-actions";
import { PageHeader } from "@/components/layout/page-header";
import { computeAge } from "@/lib/baby/age";
import { getAccess, getCurrentBaby } from "@/lib/auth/dal";
import { ESSENTIALS, ESSENTIAL_STAGES, type EssentialStage, isEssentialStage, priceLinks, stageForAge } from "@/lib/catalog/essentials";
import { externalPricesEnabled } from "@/lib/catalog/external-prices";
import { bestOffer, deliveredPrice, formatEuro } from "@/lib/catalog/pricing";
import { getCatalogProducts } from "@/lib/catalog/queries";
import { parisDayKey } from "@/lib/time";

export const metadata: Metadata = { title: "Essentiels 0-2 ans" };

export default async function EssentialsPage({ searchParams }: PageProps<"/comparateur/essentiels">) {
  const [params, baby, { areas }, diapers, equipment, wipes] = await Promise.all([
    searchParams,
    getCurrentBaby(),
    getAccess(),
    getCatalogProducts({ kind: "diapers" }),
    getCatalogProducts({ kind: "equipment" }),
    getCatalogProducts({ categorySlug: "lingettes" }),
  ]);
  const months = baby ? computeAge(baby.birth_date, parisDayKey(new Date())).totalDays / 30.4375 : 0;
  const stage: EssentialStage = isEssentialStage(params.age) ? params.age : stageForAge(Math.max(0, months));
  const products = [...diapers, ...equipment, ...wipes];
  const online = externalPricesEnabled();

  /** Prix d'entrée du catalogue (meilleure offre livrée) et nombre de produits d'une catégorie. */
  const catalogFor = (slug: string) => {
    const list = products.filter((p) => p.category.slug === slug);
    const prices = list.flatMap((p) => {
      const o = bestOffer(p.offers, p.units_per_pack, "delivered");
      const price = o ? deliveredPrice(o) : null;
      return price === null ? [] : [price];
    });
    return { count: list.length, from: prices.length ? Math.min(...prices) : null };
  };
  const hrefFor = (slug: string) => (slug === "couches" ? "/comparateur" : slug === "lingettes" ? null : `/comparateur/equipements?categorie=${slug}`);
  const items = ESSENTIALS.filter((e) => e.stage === stage);

  return (
    <>
      <PageHeader title="Comparateur" description="Les produits essentiels du bébé de 0 à 2 ans, et leurs prix." />
      <ComparatorTabs current="essentiels" />
      <DemoNotice show={products.some((p) => p.is_demo)} />

      <div className="mb-4">
        <ChipLinks
          label="Âge"
          items={(Object.keys(ESSENTIAL_STAGES) as EssentialStage[]).map((k) => ({
            href: `/comparateur/essentiels?age=${k}`,
            label: ESSENTIAL_STAGES[k].label,
            active: k === stage,
          }))}
        />
      </div>
      <p className="mb-5 text-sm text-muted-foreground">
        Liste indicative, à adapter à votre situation{baby ? ` (${baby.first_name} : ${ESSENTIAL_STAGES[stageForAge(Math.max(0, months))].label})` : ""}.
        {" "}« Prix réels » ouvre les comparateurs publics dans un nouvel onglet, avec seulement le nom du produit.
        {online && " « Prix en supermarché » compare Leclerc, Auchan, Carrefour… (AZ Labs)."}
      </p>

      <ul className="grid gap-3 md:grid-cols-2" aria-label={`Essentiels ${ESSENTIAL_STAGES[stage].label}`}>
        {items.map((e) => {
          const cat = e.category ? catalogFor(e.category) : null;
          const href = e.category ? hrefFor(e.category) : null;
          return (
            <li key={e.id}>
              <article aria-label={e.name} className="grid h-full gap-2 rounded-[24px] glass ring-1 ring-white/70 p-4">
                <h2 className="font-bold">{e.name}</h2>
                <p className="text-sm text-muted-foreground">{e.why}</p>
                {e.safety && (
                  <p className="flex items-start gap-1.5 text-xs font-medium text-sage-strong">
                    <ShieldCheckIcon aria-hidden className="mt-0.5 size-3.5 shrink-0" /> Sécurité : vérifiez la {e.safety}, l&apos;âge et le poids admis.
                  </p>
                )}
                {cat && cat.count > 0 ? (
                  <p className="text-sm">
                    {cat.count} produit{cat.count > 1 ? "s" : ""} au catalogue
                    {cat.from !== null && (
                      <>
                        {" "}
                        · à partir de <strong>{formatEuro(cat.from)}</strong> livré
                      </>
                    )}
                    {href && (
                      <>
                        {" "}
                        <Link href={href} className="inline-flex items-center gap-1 font-semibold text-primary underline-offset-4 hover:underline">
                          Comparer <ArrowRightIcon aria-hidden className="size-3.5" />
                        </Link>
                      </>
                    )}
                  </p>
                ) : null}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className="font-semibold">Prix réels :</span>
                  {priceLinks(e).map((l) => (
                    <a
                      key={l.name}
                      href={l.href}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      aria-label={`Comparer les prix sur ${l.name} : ${e.name} (nouvel onglet)`}
                      className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
                    >
                      {l.name} <ExternalLinkIcon aria-hidden className="size-3" />
                    </a>
                  ))}
                </div>
                <div className="mt-auto">
                  <EssentialActions id={e.id} name={e.name} canList={areas.has("stocks")} grocery={online && Boolean(e.grocery)} />
                </div>
              </article>
            </li>
          );
        })}
      </ul>
    </>
  );
}
