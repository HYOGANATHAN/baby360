import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Administration" };

/**
 * Espace administrateur du catalogue. L'accès est vérifié côté serveur
 * (requireAdmin renvoie une 404 aux autres comptes) et l'écriture du
 * catalogue est de toute façon refusée par RLS à un non-administrateur.
 */
export default async function AdminPage() {
  await requireAdmin();
  const supabase = await createClient();
  const [brands, retailers, products, promotions] = await Promise.all([
    supabase.from("brands").select("id", { count: "exact", head: true }),
    supabase.from("retailers").select("id", { count: "exact", head: true }),
    supabase.from("products").select("id", { count: "exact", head: true }),
    supabase.from("promotions").select("id", { count: "exact", head: true }),
  ]);
  const stats = [
    { label: "Marques", value: brands.count },
    { label: "Enseignes", value: retailers.count },
    { label: "Produits", value: products.count },
    { label: "Promotions", value: promotions.count },
  ];
  return (
    <>
      <PageHeader title="Administration" description="Catalogue de produits, enseignes et promotions." />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} size="sm">
            <CardContent>
              <p className="text-xs font-medium text-muted-foreground">{s.label}</p>
              <p className="text-2xl font-bold">{s.value ?? "—"}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Gestion du catalogue</CardTitle>
          <CardDescription>
            Les formulaires d&apos;ajout et de modification arrivent avec le comparateur (phase 3). Les droits sont déjà
            appliqués par la base.
          </CardDescription>
        </CardHeader>
      </Card>
    </>
  );
}
