import type { Metadata } from "next";
import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { ChipLinks } from "@/components/catalog/chip-links";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth/dal";
import { getCategories } from "@/lib/catalog/queries";
import { createClient } from "@/lib/supabase/server";
import { AdminNav, StatusPill } from "../admin-nav";

export const metadata: Metadata = { title: "Produits et offres" };

export default async function AdminProductsPage({ searchParams }: PageProps<"/admin/produits">) {
  await requireAdmin();
  const [params, categories] = await Promise.all([searchParams, getCategories()]);
  const category = categories.find((c) => c.slug === params.categorie) ?? null;
  const supabase = await createClient();
  let query = supabase
    .from("products")
    .select("id, name, range_name, size_label, units_per_pack, is_active, is_demo, brand:brands(name), category_id, offers:product_offers(id)")
    .order("name");
  if (category) query = query.eq("category_id", category.id);
  const { data: products } = await query.limit(1000);

  return (
    <>
      <PageHeader title="Produits et offres">
        <Link href="/admin/produits/nouveau" className={buttonVariants()}>
          <PlusIcon aria-hidden />
          Ajouter un produit
        </Link>
      </PageHeader>
      <AdminNav current="produits" />
      <div className="mb-4">
        <ChipLinks
          label="Catégorie"
          items={[
            { href: "/admin/produits", label: "Toutes", active: !category },
            ...categories.map((c) => ({ href: `/admin/produits?categorie=${c.slug}`, label: c.name, active: c.id === category?.id })),
          ]}
        />
      </div>
      {!products?.length ? (
        <p className="rounded-[28px] glass ring-1 ring-white/70 p-6 text-sm text-muted-foreground">Aucun produit dans cette catégorie.</p>
      ) : (
        <div className="relative overflow-x-auto rounded-[28px] glass ring-1 ring-white/70">
          <table className="w-full min-w-[640px] text-left text-sm">
            <caption className="sr-only">Produits du catalogue</caption>
            <thead>
              <tr className="border-b text-xs text-muted-foreground">
                <th scope="col" className="p-3 font-medium">Produit</th>
                <th scope="col" className="p-3 font-medium">Catégorie</th>
                <th scope="col" className="p-3 font-medium">Taille</th>
                <th scope="col" className="p-3 font-medium">Offres</th>
                <th scope="col" className="p-3 font-medium">État</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id} className="border-b last:border-0">
                  <th scope="row" className="p-3 font-medium">
                    <Link href={`/admin/produits/${p.id}`} className="text-sage-strong underline-offset-4 hover:underline">
                      {[p.brand?.name, p.name, p.range_name].filter(Boolean).join(" · ")}
                    </Link>
                  </th>
                  <td className="p-3">{categories.find((c) => c.id === p.category_id)?.name}</td>
                  <td className="p-3">{p.size_label ? `${p.size_label} · ${p.units_per_pack}` : "—"}</td>
                  <td className="p-3 tabular-nums">{p.offers.length}</td>
                  <td className="flex flex-wrap gap-1 p-3">
                    <StatusPill tone={p.is_active ? "ok" : "muted"}>{p.is_active ? "Visible" : "Masqué"}</StatusPill>
                    {p.is_demo && <StatusPill tone="warn">Fictif</StatusPill>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
