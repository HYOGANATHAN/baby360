import { describe, expect, it } from "vitest";
import { consumption, formulaMl } from "@/lib/stock-consumption";

const now = new Date("2026-12-14T18:00:00+01:00");
const ev = (type: string, at: string, data: Record<string, unknown> | null = null) => ({ type, started_at: at, data });

describe("consommation de couches et de lait infantile", () => {
  it("moyenne par jour depuis la première saisie, rapportée à 7 jours et au mois", () => {
    // 4 jours observés (11 au 14 décembre), 24 changes : 6 par jour
    const diapers = Array.from({ length: 24 }, (_, i) => ev("diaper", `2026-12-${String(11 + (i % 4)).padStart(2, "0")}T09:00:00+01:00`));
    const { diapers: c } = consumption(diapers, now);
    expect(c).toMatchObject({ days: 4, total: 24, perDay: 6, perWeek: 42, perMonth: 180, last7: 24 });
  });

  it("lait infantile seulement, biberons terminés ; fenêtre de 30 jours", () => {
    const events = [
      ev("bottle", "2026-12-14T08:00:00+01:00", { volume_ml: 150, milk_type: "formula" }),
      ev("bottle", "2026-12-14T11:00:00+01:00", { volume_ml: 150 }), // type absent : lait infantile
      ev("bottle", "2026-12-14T14:00:00+01:00", { volume_ml: 120, milk_type: "breast_milk" }),
      ev("bottle", "2026-12-14T17:00:00+01:00", {}), // en cours
      ev("bottle", "2026-11-01T08:00:00+01:00", { volume_ml: 900 }), // hors des 30 jours
    ];
    const { formulaMl: c, diapers } = consumption(events, now);
    expect(diapers).toBeNull();
    expect(c).toMatchObject({ days: 1, total: 300, perDay: 300, perWeek: 2100, perMonth: 9000 });
  });

  it("biberon : lait infantile terminé seulement", () => {
    expect(formulaMl(ev("bottle", "2026-12-14T08:00:00Z", { volume_ml: 90 }))).toBe(90);
    expect(formulaMl(ev("bottle", "2026-12-14T08:00:00Z", { volume_ml: 90, milk_type: "other" }))).toBeNull();
    expect(formulaMl(ev("diaper", "2026-12-14T08:00:00Z", { volume_ml: 90 }))).toBeNull();
  });
});
