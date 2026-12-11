import type { Metadata } from "next";
import { SectionTabs, STOCK_TABS } from "@/components/layout/section-tabs";
import { AddItemForm, ShoppingList } from "@/components/stock/shopping-list";
import { AddToListButton } from "@/components/stock/stock-forms";
import { StockStatusBadge } from "@/components/stock/stock-status";
import { RealtimeRefresh } from "@/components/tracking/realtime-refresh";
import { getAppContext, requireArea } from "@/lib/auth/dal";
import { getShoppingList, getStockLevels } from "@/lib/household/queries";
import { autonomyLabel, needsAlert, shoppingLabel, stockStatus } from "@/lib/stock";

export const metadata: Metadata = { title: "Liste de courses" };

export default async function ShoppingListPage() {
  await requireArea("stocks");
  const { household } = await getAppContext();
  const now = new Date();
  const [items, stocks] = await Promise.all([getShoppingList(household.id), getStockLevels(household.id)]);
  const pending = new Set(items.filter((i) => !i.done_at).map((i) => i.label));
  // Suggestions : stocks à surveiller qui ne sont pas déjà à acheter.
  const suggestions = stocks
    .map((s) => ({ ...s, status: stockStatus(s, now) }))
    .filter((s) => needsAlert(s.status) && !pending.has(shoppingLabel(s)));

  return (
    <>
      <RealtimeRefresh householdId={household.id} tables={["shopping_list_items", "inventory_movements"]} />
      <div className="mb-4">
        <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">Liste de courses</h1>
        <p className="text-sm text-muted-foreground">Partagée avec l&apos;autre parent du foyer, mise à jour en direct.</p>
      </div>
      <SectionTabs label="Stocks et courses" current="/stocks/courses" tabs={STOCK_TABS} />

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem] lg:items-start">
        <div className="grid gap-6">
          <div className="rounded-[28px] glass ring-1 ring-white/70 p-4">
            <AddItemForm />
          </div>
          <ShoppingList items={items} />
        </div>

        {suggestions.length > 0 && (
          <aside aria-labelledby="suggestions" className="grid gap-3 rounded-2xl border bg-warn-soft/50 p-4">
            <h2 id="suggestions" className="font-bold">
              Suggestions d&apos;après vos stocks
            </h2>
            <ul className="grid gap-3">
              {suggestions.map((s) => (
                <li key={s.inventory_id} className="grid gap-1.5">
                  <span className="font-medium">{shoppingLabel(s)}</span>
                  <StockStatusBadge status={s.status} />
                  <span className="text-xs text-muted-foreground">{autonomyLabel(s, now)}</span>
                  <div>
                    <AddToListButton inventoryId={s.inventory_id} name={s.name} />
                  </div>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>
    </>
  );
}
