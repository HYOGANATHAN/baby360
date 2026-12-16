import type { Metadata } from "next";
import { Comparator } from "@/components/catalog/comparator";
import { PageHeader } from "@/components/layout/page-header";
import { getAccess } from "@/lib/auth/dal";
import { getBabyShoppingContext } from "@/lib/catalog/baby-context";
import { getBrandPreferences } from "@/lib/catalog/brand-preferences";
import { isCompareItem } from "@/lib/catalog/compare-items";
import { externalPricesEnabled } from "@/lib/catalog/external-prices";

export const metadata: Metadata = { title: "Comparateur" };

/**
 * Comparateur de prix des produits de bébé vendus en supermarché : un produit
 * à la fois, la marque préférée du foyer, la taille de couches du bébé, et les
 * offres de toutes les enseignes classées au prix unitaire (AZ Labs).
 */
export default async function ComparatorPage({ searchParams }: PageProps<"/comparateur">) {
  const [params, prefs, baby, { areas }] = await Promise.all([searchParams, getBrandPreferences(), getBabyShoppingContext(), getAccess()]);
  return (
    <>
      <PageHeader title="Comparateur" description="Les prix des produits de bébé dans toutes les enseignes, au prix unitaire." />
      <Comparator
        online={externalPricesEnabled()}
        initialItem={isCompareItem(params.produit) ? params.produit : "couches"}
        initialPrefs={prefs}
        diaperSize={baby.diaper?.size ?? null}
        diaperBasis={baby.diaperBasis}
        initialMilk={baby.milk}
        firstName={baby.firstName}
        canList={areas.has("stocks")}
      />
    </>
  );
}
