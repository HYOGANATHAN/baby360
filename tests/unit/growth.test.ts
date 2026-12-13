import { describe, expect, it } from "vitest";
import { growthAgeDays, growthCurve, lmsAt, percentileLabel, prematureOffsetDays, valueAtZ, zScore } from "@/lib/growth/curves";
import { dailyMilkGuide, milkGuideText } from "@/lib/growth/milk";

describe("courbes OMS", () => {
  it("retrouve les valeurs publiées par l'OMS", () => {
    // Garçon à la naissance : médiane 3,3 kg, 3e percentile 2,5 kg, 97e 4,3 kg
    const birth = lmsAt("weight", "male", 0)!;
    expect(valueAtZ(birth, 0)).toBeCloseTo(3.3464, 3);
    expect(valueAtZ(birth, -1.880794)).toBeCloseTo(2.5, 1);
    expect(valueAtZ(birth, 1.880794)).toBeCloseTo(4.3, 1);
    // Fille à 12 mois : taille médiane 74,0 cm ; garçon à 12 mois : poids médian 9,6 kg
    expect(valueAtZ(lmsAt("length", "female", 365.25)!, 0)).toBeCloseTo(74.0, 0);
    expect(valueAtZ(lmsAt("weight", "male", 365.25)!, 0)).toBeCloseTo(9.65, 1);
  });

  it("donne le percentile d'une mesure", () => {
    const lms = lmsAt("weight", "female", 60)!;
    expect(percentileLabel(zScore(lms, valueAtZ(lms, 0)))).toBe("50e percentile");
    expect(percentileLabel(zScore(lms, valueAtZ(lms, -1.880794)))).toBe("3e percentile");
    expect(percentileLabel(-3)).toBe("sous le 1er percentile");
    expect(percentileLabel(3)).toBe("au-delà du 99e percentile");
    expect(lmsAt("weight", "female", -1)).toBeNull();
    expect(lmsAt("weight", "female", 4000)).toBeNull();
  });

  it("âge corrigé pour un bébé né avant terme, jusqu'à 2 ans", () => {
    expect(prematureOffsetDays("2026-01-01", "2026-01-10")).toBe(0); // moins de 3 semaines : à terme
    const offset = prematureOffsetDays("2026-01-01", "2026-02-15");
    expect(offset).toBe(45);
    expect(growthAgeDays("2026-01-01", "2026-03-02", offset)).toBe(15);
    expect(growthAgeDays("2026-01-01", "2028-06-01", offset)).toBe(882); // après 2 ans corrigés : âge réel
  });

  it("courbe : zones de référence, points du bébé et tableau des mesures", () => {
    const c = growthCurve({
      measure: "weight",
      sex: "female",
      birthDate: "2026-10-01",
      dueDate: null,
      points: [
        { day: "2026-10-01", value: 3.2 },
        { day: "2026-11-15", value: 4.6 },
      ],
      todayKey: "2026-12-13",
    });
    expect(c.xMin).toBe(0);
    expect(c.xMax).toBe(6);
    expect(c.rows[0]).toMatchObject({ age: 0, baby: 3.2 });
    expect(c.rows[0].outer?.[0]).toBeLessThan(c.rows[0].p50!);
    expect(c.rows.filter((r) => r.baby !== undefined)).toHaveLength(2);
    expect(c.measures.map((m) => m.ageLabel)).toEqual(["Naissance", "1 mois et 14 jours"]);
    expect(c.measures[1].percentile).toMatch(/percentile$/);

    const noSex = growthCurve({ measure: "length", sex: null, birthDate: "2026-10-01", dueDate: null, points: [{ day: "2026-11-15", value: 55 }], todayKey: "2026-12-13" });
    expect(noSex.hasReference).toBe(false);
    expect(noSex.rows).toEqual([{ age: 1.478, baby: 55 }]); // 45 jours
    expect(noSex.measures[0].percentile).toBeNull();
  });
});

describe("repère de lait par jour", () => {
  const today = "2026-12-13";
  it("règle d'Appert entre 7 jours et 6 mois", () => {
    const guide = dailyMilkGuide({ ageDays: 40, weight: { kg: 4.5, day: "2026-12-01" }, todayKey: today });
    expect(guide).toMatchObject({ kind: "appert", minMl: 650, maxMl: 700, stale: false });
    expect(milkGuideText(guide).value).toBe("650 à 700 ml par jour");
  });

  it("plafonné à 1 litre, poids ancien signalé", () => {
    const guide = dailyMilkGuide({ ageDays: 170, weight: { kg: 8.2, day: "2026-10-01" }, todayKey: today });
    expect(guide).toMatchObject({ kind: "appert", minMl: 1000, maxMl: 1000, stale: true });
    const text = milkGuideText(guide);
    expect(text.value).toMatch(/^environ 1\s000 ml par jour$/); // espace insécable fine à la française
    expect(text.detail).toBe("Règle d'Appert, pour 8,2 kg (poids de plus d'un mois : ajoutez une mesure récente).");
  });

  it("première semaine, sans poids, après 6 mois", () => {
    expect(milkGuideText(dailyMilkGuide({ ageDays: 3, weight: { kg: 3.3, day: today }, todayKey: today })).value).toBeNull();
    expect(dailyMilkGuide({ ageDays: 30, weight: null, todayKey: today }).kind).toBe("no-weight");
    expect(milkGuideText(dailyMilkGuide({ ageDays: 200, weight: null, todayKey: today })).value).toBe("environ 500 ml par jour");
    expect(dailyMilkGuide({ ageDays: 400, weight: null, todayKey: today })).toMatchObject({ growingUpMilk: true });
  });
});
