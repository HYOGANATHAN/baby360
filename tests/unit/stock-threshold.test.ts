import { describe, expect, it } from "vitest";
import { stockAlerts } from "@/lib/push/stock-alerts";
import { alertThreshold, stockStatus, thresholdLabel, thresholdReached } from "@/lib/stock";

const NOW = new Date("2026-12-17T12:00:00Z");
const level = (remaining: number, extra: object = {}) => ({ remaining, consumed_14d: 0, first_movement_at: null, category: "diapers", ...extra });

describe("seuil d'alerte des stocks", () => {
  it("par défaut 10 % du stock après le dernier achat (arrondi à l'unité supérieure)", () => {
    expect(alertThreshold(level(40, { restock_level: 88 }))).toEqual({ value: 9, custom: false });
    expect(alertThreshold(level(40, { restock_level: 50 }))).toEqual({ value: 5, custom: false });
    expect(alertThreshold(level(1, { restock_level: 2.5, category: "formula" }))).toEqual({ value: 0.3, custom: false });
    expect(alertThreshold(level(40))).toBeNull(); // aucun achat enregistré
    expect(alertThreshold(level(40, { restock_level: 88, alert_threshold: 20 }))).toEqual({ value: 20, custom: true });
    expect(alertThreshold(level(40, { restock_level: 88, alert_threshold: 0 }))).toEqual({ value: 0, custom: true });
  });

  it("seuil atteint : stock bas, même sans consommation récente", () => {
    expect(thresholdReached(level(9, { restock_level: 88 }))).toBe(true);
    expect(thresholdReached(level(10, { restock_level: 88 }))).toBe(false);
    expect(stockStatus(level(9, { restock_level: 88 }), NOW)).toBe("low");
    expect(stockStatus(level(10, { restock_level: 88 }), NOW)).toBe("unknown");
    expect(stockStatus(level(19, { restock_level: 88, alert_threshold: 20 }), NOW)).toBe("low");
    expect(stockStatus(level(0, { restock_level: 88 }), NOW)).toBe("empty");
    expect(thresholdLabel({ ...level(40, { restock_level: 88 }), unit: "couches" })).toBe("Alerte à 9 couches (10 % du dernier achat)");
    expect(thresholdLabel({ ...level(40, { restock_level: 1, alert_threshold: 1, category: "formula" }), unit: "boîtes" })).toBe("Alerte à 1 boîte (seuil choisi)");
  });

  it("notification : une par réapprovisionnement, seulement sous le seuil et avec des abonnés", () => {
    const base = { inventory_id: "i1", name: "Couches T3", unit: "couches", alert_threshold: null, restock_level: 88, restock_id: "m1", user_ids: ["u1", "u2"] };
    const alerts = stockAlerts([
      { ...base, remaining: 8 },
      { ...base, inventory_id: "i2", remaining: 30 },
      { ...base, inventory_id: "i3", remaining: 2, user_ids: [] },
      { ...base, inventory_id: "i4", name: "Lait", unit: "boîtes", remaining: 0, restock_level: 3 },
    ]);
    expect(alerts.map((a) => a.key)).toEqual(["stock:i1:m1", "stock:i4:m1"]);
    expect(alerts[0]).toMatchObject({ userIds: ["u1", "u2"], message: { title: "Stock bas : Couches T3", body: "Il reste 8 couches (alerte à 9). Pensez à en racheter.", url: "/stocks" } });
    expect(alerts[1].message.title).toBe("Stock épuisé : Lait");
  });
});
