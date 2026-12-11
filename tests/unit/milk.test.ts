import { describe, expect, it } from "vitest";
import { consumeBefore, consumeBeforeLabel, formatMl, milkStatus, summarizeMilk } from "@/lib/milk";
import { milkStockSchema } from "@/lib/validation/family";

const at = (iso: string) => new Date(iso);

describe("lait maternel", () => {
  it("calcule la date limite selon le lieu", () => {
    const pumped = at("2026-12-10T08:00:00Z");
    expect(consumeBefore(pumped, "room").toISOString()).toBe("2026-12-10T12:00:00.000Z");
    expect(consumeBefore(pumped, "fridge").toISOString()).toBe("2026-12-12T08:00:00.000Z");
    expect(consumeBefore(pumped, "freezer").getTime() - pumped.getTime()).toBe(120 * 86_400_000);
  });

  it("donne l'état : bon, prioritaire, dépassé", () => {
    const pumped = at("2026-12-10T08:00:00Z");
    expect(milkStatus(pumped, "fridge", at("2026-12-10T20:00:00Z"))).toBe("ok");
    expect(milkStatus(pumped, "fridge", at("2026-12-11T21:00:00Z"))).toBe("soon");
    expect(milkStatus(pumped, "fridge", at("2026-12-12T08:00:00Z"))).toBe("expired");
    expect(milkStatus(pumped, "room", at("2026-12-10T11:30:00Z"))).toBe("soon");
  });

  it("formate l'échéance en heure de Paris", () => {
    const pumped = at("2026-12-10T08:00:00Z"); // 09:00 à Paris
    expect(consumeBeforeLabel(pumped, "room", at("2026-12-10T09:00:00Z"))).toBe("avant aujourd'hui à 13:00");
    expect(consumeBeforeLabel(pumped, "freezer", at("2026-12-10T09:00:00Z"))).toMatch(/^avant le 9 avril 2027$/);
  });

  it("totalise par lieu en ignorant les contenants vides", () => {
    const s = summarizeMilk([
      { storage: "fridge", remaining_ml: 120 },
      { storage: "fridge", remaining_ml: 0 },
      { storage: "freezer", remaining_ml: 150 },
      { storage: "inconnu", remaining_ml: 50 },
    ]);
    expect(s.byStorage.fridge).toEqual({ ml: 120, count: 1 });
    expect(s.byStorage.freezer).toEqual({ ml: 150, count: 1 });
    expect(s.total).toBe(270);
    expect(formatMl(1250)).toBe("1,25 L");
  });

  it("refuse un tirage dans le futur et une quantité hors bornes", () => {
    const future = new Date(Date.now() + 86_400_000);
    const local = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" }).format(future).replace(" ", "T");
    expect(milkStockSchema.safeParse({ volume_ml: "120", pumped_at: local, storage: "fridge" }).success).toBe(false);
    expect(milkStockSchema.safeParse({ volume_ml: "0", pumped_at: "2026-12-10T09:00", storage: "fridge" }).success).toBe(false);
    expect(milkStockSchema.safeParse({ volume_ml: "120", pumped_at: "2026-12-10T09:00", storage: "fridge" }).success).toBe(true);
  });
});
