import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth/dal";
import { formatEuro } from "@/lib/catalog/pricing";
import { createClient } from "@/lib/supabase/server";
import { formatDate, parisDayKey } from "@/lib/time";
import { AdminNav, StatusPill } from "../../admin-nav";
import { DeleteOfferButton, OfferForm, ProductForm } from "../../forms";
import { getAdminOptions } from "../options";

export const metadata: Metadata = { title: "Fiche produit" };

export default async function EditProductPage({ params, searchParams }: PageProps<"/admin/produits/[id]">) {
  await requireAdmin();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const [{ data: product }, options] = await Promise.all([
    supabase
      .from("products")
      .select(
        "*, brand:brands(name), attributes:product_attributes(key, value, sort_order), offers:product_offers(id, retailer_id, price_eur, promo_price_eur, shipping_eur, availability, merchant_url, is_demo, checked_at, retailer:retailers(name))",
      )
      .eq("id", id)
      .maybeSingle(),
    getAdminOptions(),
  ]);
  if (!product) notFound();

  const attributes = [...product.attributes]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((a) => `${a.key} : ${a.value}`)
    .join("\n");
  const offers = [...product.offers].sort((a, b) => (a.retailer?.name ?? "").localeCompare(b.retailer?.name ?? "", "fr"));
  const title = [product.brand?.name, product.name].filter(Boolean).join(" · ");

  return (
    <>
      <PageHeader title={title} description={product.is_active ? "Visible par les parents." : "Masqué aux parents."} />
      <AdminNav current="produits" />
      {query.cree === "1" && (
        <p role="status" className="mb-4 rounded-xl bg-ok-soft px-3 py-2 text-sm">
          Produit créé. Ajoutez maintenant ses offres.
        </p>
      )}
      <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Produit</CardTitle>
          </CardHeader>
          <CardContent>
            <ProductForm
              key={product.updated_at}
              product={{ ...product, attributes }}
              categories={options.categories}
              brands={options.brands}
            />
          </CardContent>
        </Card>
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Offres ({offers.length})</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            {offers.map((o) => (
              <details key={o.id} className="rounded-xl border px-3">
                <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-2 text-sm">
                  <strong>{o.retailer?.name}</strong>
                  {formatEuro(o.promo_price_eur ?? o.price_eur)}
                  {o.is_demo && <StatusPill tone="warn">Fictive</StatusPill>}
                  <span className="text-xs text-muted-foreground">relevé le {formatDate(parisDayKey(new Date(o.checked_at)))}</span>
                </summary>
                <div className="grid gap-3 pb-3">
                  <OfferForm productId={product.id} offer={o} retailers={options.retailers} />
                  <DeleteOfferButton id={o.id} label={o.retailer?.name ?? "offre"} />
                </div>
              </details>
            ))}
            <div className="rounded-xl bg-muted/50 p-3">
              <h3 className="mb-2 text-sm font-semibold">Nouvelle offre</h3>
              <OfferForm productId={product.id} retailers={options.retailers} />
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
