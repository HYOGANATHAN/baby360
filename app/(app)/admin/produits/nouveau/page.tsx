import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth/dal";
import { AdminNav } from "../../admin-nav";
import { ProductForm } from "../../forms";
import { getAdminOptions } from "../options";

export const metadata: Metadata = { title: "Nouveau produit" };

export default async function NewProductPage() {
  await requireAdmin();
  const { categories, brands } = await getAdminOptions();
  return (
    <>
      <PageHeader title="Nouveau produit" description="Les offres des enseignes s'ajoutent ensuite, sur la fiche du produit." />
      <AdminNav current="produits" />
      <Card>
        <CardContent>
          <ProductForm categories={categories} brands={brands} />
        </CardContent>
      </Card>
    </>
  );
}
