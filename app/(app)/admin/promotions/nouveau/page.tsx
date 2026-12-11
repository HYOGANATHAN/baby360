import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth/dal";
import { parisDayKey } from "@/lib/time";
import { AdminNav } from "../../admin-nav";
import { PromotionForm } from "../../forms";
import { getPromotionOptions } from "../promotion-options";

export const metadata: Metadata = { title: "Nouvelle promotion" };

export default async function NewPromotionPage() {
  await requireAdmin();
  const options = await getPromotionOptions();
  return (
    <>
      <PageHeader title="Nouvelle promotion" />
      <AdminNav current="promotions" />
      <Card>
        <CardContent>
          <PromotionForm retailers={options.retailers} products={options.products} todayKey={parisDayKey(new Date())} />
        </CardContent>
      </Card>
    </>
  );
}
