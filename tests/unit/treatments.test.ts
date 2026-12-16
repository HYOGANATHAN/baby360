import { describe, expect, it } from "vitest";
import { type Treatment, formatIn, medicationPlan, medicationShortcuts, rhythmLabel, scheduleLabel, slotTimesLabel, slotsFor } from "@/lib/health/treatments";
import { treatmentSchema } from "@/lib/health/treatment-schema";
import { daysBetween, stockDateReminders } from "@/lib/reminders";

const vitD: Treatment = {
  id: "t1",
  name: "Vitamine D",
  dose: "1 goutte",
  starts_on: "2026-12-01",
  ends_on: null,
  morning: 1,
  noon: 0,
  evening: 0,
  morning_at: "08:00:00",
  noon_at: "12:00:00",
  evening_at: "19:00:00",
};
const antibio: Treatment = { ...vitD, id: "t2", name: "Antibiotique", dose: null, starts_on: "2026-12-10", ends_on: "2026-12-16", morning: 1, noon: 0, evening: 2 };

// 13 décembre 2026, 10 h 00 à Paris (UTC+1)
const now = new Date("2026-12-13T09:00:00Z");

describe("traitements", () => {
  it("liste les prises du jour, celles à donner et la prochaine", () => {
    const plan = medicationPlan([vitD, antibio], [{ treatment_id: "t1", slot: "morning", started_at: "2026-12-13T07:05:00Z" }], now);
    expect(plan.today.map((d) => `${d.treatment.name}-${d.slot}-${d.given}`)).toEqual([
      "Antibiotique-morning-false",
      "Vitamine D-morning-true",
      "Antibiotique-evening-false",
    ]);
    expect(plan.toGive.map((d) => d.treatment.name)).toEqual(["Antibiotique"]);
    expect(plan.next?.slot).toBe("evening");
    expect(plan.next?.count).toBe(2);
    expect(formatIn(plan.next!.at, now)).toBe("dans 9 h");
  });

  it("raccourcis : la prise que « Donné » notera, en retard d'abord, ce qui est fait en dernier", () => {
    const future = { ...vitD, id: "t3", name: "Fer", starts_on: "2026-12-20" };
    const items = medicationShortcuts([vitD, antibio, future], [{ treatment_id: "t1", slot: "morning", started_at: "2026-12-13T07:05:00Z" }], now);
    expect(items.map((i) => `${i.treatment.name}:${i.slot}:${i.time}:${i.late}`)).toEqual(["Antibiotique:morning:08:00:true", "Vitamine D:null:null:false"]);
    // Matin donné : « Donné » passe au soir, pas encore en retard
    const later = medicationShortcuts([antibio], [{ treatment_id: "t2", slot: "morning", started_at: "2026-12-13T07:30:00Z" }], now);
    expect(later[0]).toMatchObject({ slot: "evening", time: "19:00", late: false });
  });

  it("fiche : rythme et heures", () => {
    expect(rhythmLabel(antibio)).toBe("2 fois par jour");
    expect(slotTimesLabel(antibio)).toBe("Matin 08:00 · Soir 19:00 (×2)");
  });

  it("propose le lendemain quand tout est donné, et ignore un traitement terminé", () => {
    const evening = new Date("2026-12-13T20:00:00Z"); // 21 h
    const done = { ...antibio, ends_on: "2026-12-12" };
    const plan = medicationPlan([vitD, done], [{ treatment_id: "t1", slot: "morning", started_at: "2026-12-13T07:05:00Z" }], evening);
    expect(plan.today).toHaveLength(1);
    expect(plan.toGive).toHaveLength(0);
    expect(plan.next?.day).toBe("2026-12-14");
    expect(formatIn(plan.next!.at, evening)).toBe("dans 11 h");
  });

  it("décrit le rythme et valide la saisie", () => {
    expect(scheduleLabel(antibio)).toBe("Matin, soir ×2");
    const ok = treatmentSchema.safeParse({ name: " Vitamine D ", starts_on: "2026-12-13", ends_on: "", morning: "1", noon: "0", evening: "0" });
    expect(ok.success && ok.data).toMatchObject({ name: "Vitamine D", ends_on: null, morning_at: "08:00", evening_at: "19:00" });
    const none = treatmentSchema.safeParse({ name: "Fer", starts_on: "2026-12-13", morning: "0", noon: "0", evening: "0" });
    expect(none.success).toBe(false);
    const backwards = treatmentSchema.safeParse({ name: "Fer", starts_on: "2026-12-13", ends_on: "2026-12-01", morning: "1", noon: "0", evening: "0" });
    expect(backwards.success).toBe(false);
  });
});

describe("rythme des prises", () => {
  it("donne les moments d'une, deux ou trois prises par jour", () => {
    expect(slotsFor("once")).toEqual({ morning: 1, noon: 0, evening: 0 });
    expect(slotsFor("once", "noon")).toEqual({ morning: 0, noon: 1, evening: 0 });
    expect(slotsFor("twice")).toEqual({ morning: 1, noon: 0, evening: 1 });
    expect(slotsFor("thrice")).toEqual({ morning: 1, noon: 1, evening: 1 });
  });

  it("ne vérifie l'ordre des heures qu'entre les moments utilisés", () => {
    // Une prise le midi à 13 h : l'heure du soir (non utilisée) peut rester à 12 h
    const noonOnly = treatmentSchema.safeParse({ name: "Fer", starts_on: "2026-12-13", morning: "0", noon: "1", evening: "0", noon_at: "13:00", evening_at: "12:00" });
    expect(noonOnly.success).toBe(true);
    const reversed = treatmentSchema.safeParse({ name: "Fer", starts_on: "2026-12-13", morning: "1", noon: "0", evening: "1", morning_at: "20:00", evening_at: "19:00" });
    expect(reversed.success).toBe(false);
  });
});

describe("rappels importants", () => {
  it("calcule les écarts de jours", () => {
    expect(daysBetween("2026-12-13", "2026-12-20")).toBe(7);
    expect(daysBetween("2026-12-13", "2026-12-12")).toBe(-1);
  });

  it("rappelle la péremption et la boîte ouverte depuis trop longtemps", () => {
    const r = stockDateReminders(
      [
        { inventory_id: "a", name: "Lait 1er âge", expires_on: "2026-12-18", opened_on: "2026-11-10" },
        { inventory_id: "b", name: "Lait 2e âge", expires_on: "2027-06-01", opened_on: "2026-12-01" },
        { inventory_id: "c", name: "Ancienne boîte", expires_on: "2026-12-01", opened_on: null },
      ],
      "2026-12-13",
    );
    expect(r.map((x) => `${x.id}:${x.tone}`)).toEqual(["exp-a:warn", "open-a:alert", "exp-c:alert"]);
    expect(r[0].detail).toMatch(/^Périme le .* \(dans 5 jours\)\.$/);
  });
});
