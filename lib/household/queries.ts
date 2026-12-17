import "server-only";
import { monthEndExclusive, monthStart } from "@/lib/budget";
import { CONSUMPTION_WINDOW_DAYS } from "@/lib/stock-consumption";
import { createClient } from "@/lib/supabase/server";
import { addDays, parisDayKey, startOfParisDay } from "@/lib/time";

/** Lectures du foyer (stocks, courses, budget). RLS limite au foyer de l'utilisateur. */

export type StockRow = {
  inventory_id: string;
  name: string;
  category: string;
  unit: string;
  size_label: string | null;
  remaining: number;
  consumed_14d: number;
  first_movement_at: string | null;
  deduct_on_diaper_change: boolean;
  expires_on: string | null;
  opened_on: string | null;
  deduct_on_bottle: boolean;
  ml_per_unit: number | null;
  /** Seuil choisi par les parents ; sinon 10 % de restock_level (lib/stock.ts). */
  alert_threshold: number | null;
  /** Lingettes retirées à chaque change. */
  per_diaper_change: number | null;
  restock_level: number | null;
};

const num = (v: unknown) => (v == null ? null : Number(v));

export async function getStockLevels(householdId: string): Promise<StockRow[]> {
  const supabase = await createClient();
  const base = "inventory_id, name, category, unit, size_label, remaining, consumed_14d, first_movement_at, deduct_on_diaper_change";
  const v28 = `${base}, expires_on, opened_on, deduct_on_bottle, ml_per_unit`;
  // Colonnes des migrations récentes absentes (base pas encore à jour) : stocks sans ces options plutôt qu'une page en erreur.
  let rows: Record<string, unknown>[] | null = null;
  for (const columns of [`${v28}, alert_threshold, per_diaper_change, restock_level`, v28, base]) {
    const { data, error } = await supabase.from("inventory_levels").select(columns).eq("household_id", householdId).order("name");
    if (!error) {
      rows = (data ?? []) as unknown as Record<string, unknown>[];
      break;
    }
  }
  if (!rows) throw new Error("Impossible de charger les stocks.");
  return rows.map((r) => ({
    inventory_id: String(r.inventory_id),
    name: String(r.name ?? ""),
    category: String(r.category ?? "diapers"),
    unit: String(r.unit ?? ""),
    size_label: (r.size_label as string | null) ?? null,
    remaining: Number(r.remaining ?? 0),
    consumed_14d: Number(r.consumed_14d ?? 0),
    first_movement_at: (r.first_movement_at as string | null) ?? null,
    deduct_on_diaper_change: Boolean(r.deduct_on_diaper_change),
    expires_on: (r.expires_on as string | null) ?? null,
    opened_on: (r.opened_on as string | null) ?? null,
    deduct_on_bottle: Boolean(r.deduct_on_bottle),
    ml_per_unit: num(r.ml_per_unit),
    alert_threshold: num(r.alert_threshold),
    per_diaper_change: num(r.per_diaper_change),
    restock_level: num(r.restock_level),
  }));
}

export async function getRecentMovements(householdId: string, limit = 12) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inventory_movements")
    .select("id, kind, quantity, occurred_at, note, baby_event_id, inventory:inventories!inner(name, unit, category, is_active)")
    .eq("household_id", householdId)
    .eq("inventory.is_active", true)
    .order("occurred_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error("Impossible de charger l'historique des stocks.");
  return (data ?? []).map((m) => ({ ...m, quantity: Number(m.quantity) }));
}

export async function getShoppingList(householdId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shopping_list_items")
    .select("id, label, quantity, done_at, created_at")
    .eq("household_id", householdId)
    .order("done_at", { ascending: true, nullsFirst: true })
    .order("created_at", { ascending: true });
  if (error) throw new Error("Impossible de charger la liste de courses.");
  return data ?? [];
}

export async function getMonthExpenses(householdId: string, month: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("expenses")
    .select("id, spent_on, description, category, quantity, amount_eur, retailer_name, saving_eur, comment")
    .eq("household_id", householdId)
    .gte("spent_on", monthStart(month))
    .lt("spent_on", monthEndExclusive(month))
    .order("spent_on", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error("Impossible de charger les dépenses.");
  return (data ?? []).map((e) => ({ ...e, amount_eur: Number(e.amount_eur), saving_eur: Number(e.saving_eur) }));
}
export type ExpenseRow = Awaited<ReturnType<typeof getMonthExpenses>>[number];

export async function getMonthBudget(householdId: string, month: string): Promise<number | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("budgets")
    .select("amount_eur")
    .eq("household_id", householdId)
    .eq("month", monthStart(month))
    .maybeSingle();
  return data ? Number(data.amount_eur) : null;
}

/** Contenants de lait maternel non vides, du plus ancien au plus récent (à utiliser en premier). */
export async function getMilkStocks(householdId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("breast_milk_stock_levels")
    .select("id, pumped_at, storage, volume_ml, remaining_ml")
    .eq("household_id", householdId)
    .gt("remaining_ml", 0)
    .order("pumped_at", { ascending: true });
  if (error) throw new Error("Impossible de charger le stock de lait.");
  return data.map((r) => ({ ...r, id: r.id!, pumped_at: r.pumped_at!, storage: r.storage!, volume_ml: r.volume_ml!, remaining_ml: r.remaining_ml! }));
}

/** Changes de couche et biberons du foyer sur les 30 derniers jours (consommation, RLS). */
export async function getConsumptionEvents(householdId: string, now = new Date()) {
  const supabase = await createClient();
  const from = startOfParisDay(addDays(parisDayKey(now), -(CONSUMPTION_WINDOW_DAYS - 1))).toISOString();
  const { data, error } = await supabase
    .from("baby_events")
    .select("type, started_at, data")
    .eq("household_id", householdId)
    .in("type", ["diaper", "bottle"])
    .gte("started_at", from)
    .limit(5000);
  if (error) return [];
  return (data ?? []).map((e) => ({ type: e.type, started_at: e.started_at, data: (e.data ?? null) as Record<string, unknown> | null }));
}
