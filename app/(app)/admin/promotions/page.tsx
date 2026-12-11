import type { Metadata } from "next";
import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth/dal";
import { formatEuro } from "@/lib/catalog/pricing";
import { PROMO_CATEGORIES, formatDiscount } from "@/lib/catalog/promotions";
import { getPromotions } from "@/lib/catalog/queries";
import { formatDate, parisDayKey } from "@/lib/time";
import { AdminNav, StatusPill } from "../admin-nav";

export const metadata: Metadata = { title: "Promotions (administration)" };

export default async function AdminPromotionsPage({ searchParams }: PageProps<"/admin/promotions">) {
  await requireAdmin();
  const [params, promotions] = await Promise.all([searchParams, getPromotions()]);
  const today = parisDayKey(new Date());
  const status = (p: (typeof promotions)[number]) =>
    !p.is_active
      ? ({ tone: "muted", label: "Désactivée" } as const)
      : p.ends_on < today
        ? ({ tone: "low", label: "Expirée" } as const)
        : p.starts_on > today
          ? ({ tone: "warn", label: "À venir" } as const)
          : ({ tone: "ok", label: "En cours" } as const);
  const sorted = [...promotions].sort((a, b) => b.ends_on.localeCompare(a.ends_on));

  return (
    <>
      <PageHeader title="Promotions" description="Une promotion expirée disparaît seule de l'écran des parents.">
        <Link href="/admin/promotions/nouveau" className={buttonVariants()}>
          <PlusIcon aria-hidden />
          Nouvelle promotion
        </Link>
      </PageHeader>
      <AdminNav current="promotions" />
      {params.cree === "1" && (
        <p role="status" className="mb-4 rounded-xl bg-ok-soft px-3 py-2 text-sm">
          Promotion créée.
        </p>
      )}
      {sorted.length === 0 ? (
        <p className="rounded-[28px] glass ring-1 ring-white/70 p-6 text-sm text-muted-foreground">Aucune promotion.</p>
      ) : (
        <div className="relative overflow-x-auto rounded-[28px] glass ring-1 ring-white/70">
          <table className="w-full min-w-[680px] text-left text-sm">
            <caption className="sr-only">Toutes les promotions</caption>
            <thead>
              <tr className="border-b text-xs text-muted-foreground">
                <th scope="col" className="p-3 font-medium">Promotion</th>
                <th scope="col" className="p-3 font-medium">Enseigne</th>
                <th scope="col" className="p-3 font-medium">Prix</th>
                <th scope="col" className="p-3 font-medium">Période</th>
                <th scope="col" className="p-3 font-medium">État</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((p) => {
                const s = status(p);
                return (
                  <tr key={p.id} className="border-b last:border-0">
                    <th scope="row" className="p-3 font-medium">
                      <Link href={`/admin/promotions/${p.id}`} className="text-sage-strong underline-offset-4 hover:underline">
                        {p.title}
                      </Link>
                      <span className="block text-xs font-normal text-muted-foreground">
                        {PROMO_CATEGORIES[p.category as keyof typeof PROMO_CATEGORIES] ?? p.category}
                      </span>
                    </th>
                    <td className="p-3">{p.retailer?.name}</td>
                    <td className="p-3 tabular-nums">
                      {formatEuro(p.promo_price_eur)} <span className="text-xs text-muted-foreground">{formatDiscount(p.discount_pct)}</span>
                    </td>
                    <td className="p-3 text-xs">
                      {formatDate(p.starts_on)} → {formatDate(p.ends_on)}
                    </td>
                    <td className="flex flex-wrap gap-1 p-3">
                      <StatusPill tone={s.tone}>{s.label}</StatusPill>
                      {p.is_demo && <StatusPill tone="muted">Fictive</StatusPill>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
