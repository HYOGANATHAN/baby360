import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { AdminNav, StatusPill } from "../admin-nav";
import { BrandForm, RetailerForm } from "../forms";

export const metadata: Metadata = { title: "Marques et enseignes" };

export default async function BrandsRetailersPage() {
  await requireAdmin();
  const supabase = await createClient();
  const [brands, retailers] = await Promise.all([
    supabase.from("brands").select("id, name").order("name"),
    supabase.from("retailers").select("id, name, website, is_active").order("name"),
  ]);
  return (
    <>
      <PageHeader title="Marques et enseignes" />
      <AdminNav current="marques" />
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Marques ({brands.data?.length ?? 0})</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <BrandForm />
            <ul className="grid gap-2">
              {brands.data?.map((b) => (
                <li key={b.id}>
                  <details className="rounded-xl border px-3">
                    <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">{b.name}</summary>
                    <div className="pb-3">
                      <BrandForm brand={b} />
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Enseignes ({retailers.data?.length ?? 0})</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <RetailerForm />
            <ul className="grid gap-2">
              {retailers.data?.map((r) => (
                <li key={r.id}>
                  <details className="rounded-xl border px-3">
                    <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium">
                      {r.name}
                      {!r.is_active && <StatusPill tone="muted">Inactive</StatusPill>}
                    </summary>
                    <div className="pb-3">
                      <RetailerForm retailer={r} />
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
