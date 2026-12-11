import { describe, expect, it } from "vitest";
import { addMonths, byCategory, formatMonth, isMonthKey, monthEndExclusive, summarizeBudget } from "@/lib/budget";
import { unitFor, autonomyDays, autonomyLabel, dailyUse, needsAlert, observedDays, shoppingLabel, stockStatus } from "@/lib/stock";
import { budgetSchema, expenseSchema, inventorySchema, purchaseSchema, recountSchema } from "@/lib/validation/stock";

const NOW = new Date("2026-12-11T12:00:00Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();

describe("stocks : autonomie et état", () => {
  it("moyenne sur les jours observés (14 au plus)", () => {
    expect(observedDays(daysAgo(30), NOW)).toBe(14);
    expect(observedDays(daysAgo(2), NOW)).toBe(2);
    expect(observedDays(null, NOW)).toBe(1);
    expect(dailyUse({ remaining: 50, consumed_14d: 84, first_movement_at: daysAgo(30) }, NOW)).toBe(6);
  });

  it("autonomie : arrondie à l'inférieur, 0 si épuisé, null sans consommation", () => {
    expect(autonomyDays({ remaining: 50, consumed_14d: 84, first_movement_at: daysAgo(30) }, NOW)).toBe(8);
    expect(autonomyDays({ remaining: 0, consumed_14d: 84, first_movement_at: daysAgo(30) }, NOW)).toBe(0);
    expect(autonomyDays({ remaining: 40, consumed_14d: 0, first_movement_at: daysAgo(3) }, NOW)).toBeNull();
  });

  it("états et alertes : ok ≥ 7 j, à racheter < 7 j, bas < 3 j, épuisé", () => {
    const lvl = (remaining: number) => ({ remaining, consumed_14d: 84, first_movement_at: daysAgo(30) }); // 6 / jour
    expect(stockStatus(lvl(60), NOW)).toBe("ok");
    expect(stockStatus(lvl(30), NOW)).toBe("warn");
    expect(stockStatus(lvl(12), NOW)).toBe("low");
    expect(stockStatus(lvl(-2), NOW)).toBe("empty");
    expect(stockStatus({ remaining: 5, consumed_14d: 0, first_movement_at: null }, NOW)).toBe("unknown");
    expect(needsAlert("warn") && needsAlert("low") && needsAlert("empty")).toBe(true);
    expect(needsAlert("ok") || needsAlert("unknown")).toBe(false);
  });

  it("libellés", () => {
    expect([unitFor(1, "boîtes"), unitFor(0, "couches"), unitFor(2, "couches"), unitFor(1, "ml")]).toEqual(["boîte", "couche", "couches", "ml"]);
    expect(autonomyLabel({ remaining: 50, consumed_14d: 84, first_movement_at: daysAgo(30) }, NOW)).toBe("Environ 8 jours");
    expect(autonomyLabel({ remaining: 3, consumed_14d: 84, first_movement_at: daysAgo(30) }, NOW)).toBe("Moins d'un jour");
    expect(autonomyLabel({ remaining: 3, consumed_14d: 0, first_movement_at: null }, NOW)).toMatch(/^Autonomie non estimable/);
    expect(shoppingLabel({ name: "Couches Petit Nuage", category: "diapers", size_label: "T3" })).toBe("Couches Petit Nuage (T3)");
    expect(shoppingLabel({ name: "Couches T3", category: "diapers", size_label: "T3" })).toBe("Couches T3");
  });
});

describe("budget du mois", () => {
  it("mois : validation, navigation, libellé", () => {
    expect(isMonthKey("2026-12")).toBe(true);
    expect(isMonthKey("2026-13")).toBe(false);
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(monthEndExclusive("2026-12")).toBe("2027-01-01");
    expect(formatMonth("2026-12")).toBe("décembre 2026");
  });

  it("résumé : dépensé, restant, économies réelles, état", () => {
    const expenses = [
      { amount_eur: 25.8, saving_eur: 3.1, category: "diapers" },
      { amount_eur: 120, saving_eur: 0, category: "equipment" },
      { amount_eur: 14.2, saving_eur: 1, category: "diapers" },
    ];
    expect(summarizeBudget(300, expenses)).toEqual({ spent: 160, saving: 4.1, budget: 300, remaining: 140, pct: 53, status: "ok" });
    expect(summarizeBudget(190, expenses).status).toBe("warn");
    expect(summarizeBudget(150, expenses)).toMatchObject({ remaining: -10, status: "over" });
    expect(summarizeBudget(null, expenses)).toMatchObject({ spent: 160, remaining: null, status: "none" });
    expect(byCategory(expenses)).toEqual([
      { category: "equipment", label: "Équipement", amount: 120 },
      { category: "diapers", label: "Couches", amount: 40 },
    ]);
  });
});

describe("formulaires stocks et budget", () => {
  it("stock : déduction automatique réservée aux couches", () => {
    expect(inventorySchema.safeParse({ name: "Lingettes", category: "wipes", unit: "lingettes", deduct_on_diaper_change: "on" }).success).toBe(false);
    const ok = inventorySchema.safeParse({ name: "Couches", category: "diapers", unit: "couches", size_label: "T3", initial_quantity: "52", deduct_on_diaper_change: "on" });
    expect(ok.success && ok.data).toMatchObject({ initial_quantity: 52, deduct_on_diaper_change: true });
  });

  it("achat, recomptage, dépense, budget : virgule acceptée, bornes", () => {
    const id = crypto.randomUUID();
    const p = purchaseSchema.safeParse({ inventory_id: id, quantity: "104", spent_on: "2026-12-11", amount_eur: "25,80", saving_eur: "" });
    expect(p.success && [p.data.amount_eur, p.data.saving_eur]).toEqual([25.8, null]);
    expect(purchaseSchema.safeParse({ inventory_id: id, quantity: "0", spent_on: "2026-12-11" }).success).toBe(false);
    expect(recountSchema.safeParse({ inventory_id: id, counted: "0" }).success).toBe(true);
    const e = expenseSchema.safeParse({ spent_on: "2026-12-11", description: "Couches", category: "diapers", quantity: "2", amount_eur: "25,8", saving_eur: "3" });
    expect(e.success && [e.data.amount_eur, e.data.saving_eur, e.data.quantity]).toEqual([25.8, 3, 2]);
    expect(expenseSchema.safeParse({ spent_on: "2026-12-11", description: "X", category: "diapers", quantity: "1", amount_eur: "0" }).success).toBe(false);
    expect(budgetSchema.safeParse({ month: "2026-12", amount_eur: "300" }).success).toBe(true);
    expect(budgetSchema.safeParse({ month: "2026-12-01", amount_eur: "300" }).success).toBe(false);
  });
});
