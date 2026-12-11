import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { parisDayKey } from "@/lib/time";
import { AdminNav } from "../../admin-nav";
import { PromotionForm } from "../../forms";
import { getPromotionOptions } from "../promotion-options";

export const metadata: Metadata = { title: "Modifier la promotion" };

export default async function EditPromotionPage({ params }: PageProps<"/admin/promotions/[id]">) {
  await requireAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const [{ data: promotion }, options] = await Promise.all([
    supabase.from("promotions").select("*").eq("id", id).maybeSingle(),
    getPromotionOptions(),
  ]);
  if (!promotion) notFound();
  return (
    <>
      <PageHeader title={promotion.title} description="Décochez « Active » pour retirer la promotion sans la supprimer." />
      <AdminNav current="promotions" />
      <Card>
        <CardContent>
          <PromotionForm
            key={promotion.updated_at}
            promotion={promotion}
            retailers={options.retailers}
            products={options.products}
            todayKey={parisDayKey(new Date())}
          />
        </CardContent>
      </Card>
    </>
  );
}
