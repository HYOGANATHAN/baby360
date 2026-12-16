import { describe, expect, it } from "vitest";
import { type BabyEventLike, bottleRanks, isRunning, ordinal, summarizeEvent } from "@/lib/tracking/events";
import { parseEventForm } from "@/lib/tracking/parse-event";
import { dailyStats, lastFeed, periodAverages, periodDays } from "@/lib/tracking/stats";

const NOW = new Date("2026-12-11T15:00:00Z"); // 16 h à Paris

describe("saisie d'une activité", () => {
  it("valide un biberon et convertit l'heure de Paris", () => {
    const r = parseEventForm("bottle", { started_at: "2026-12-11T14:30", volume_ml: "150", milk_type: "formula", comment: "" }, NOW);
    expect(r).toEqual({
      success: true,
      event: { type: "bottle", started_at: new Date("2026-12-11T13:30:00Z"), ended_at: null, data: { volume_ml: 150, milk_type: "formula" } },
    });
  });

  it("accepte la virgule décimale française", () => {
    const r = parseEventForm("temperature", { started_at: "2026-12-11T14:30", celsius: "37,8" }, NOW);
    expect(r.success && r.event.data).toEqual({ celsius: 37.8 });
  });

  it.each([
    ["bottle", { volume_ml: "900", milk_type: "formula" }, "volume_ml"],
    ["bottle", { volume_ml: "abc", milk_type: "formula" }, "volume_ml"],
    ["diaper", {}, "kind"],
    ["temperature", { celsius: "45" }, "celsius"],
    ["note", { text: "  " }, "text"],
  ])("refuse un %s invalide (%o)", (type, fields, errorField) => {
    const r = parseEventForm(type, { started_at: "2026-12-11T14:30", ...fields }, NOW);
    expect(r.success).toBe(false);
    if (!r.success) expect(r.fieldErrors[errorField]).toBeDefined();
  });

  it("calcule la fin d'une tétée et refuse une tétée vide", () => {
    const ok = parseEventForm("breastfeeding", { started_at: "2026-12-11T14:00", left_min: "10", right_min: "5" }, NOW);
    expect(ok.success && ok.event.ended_at?.toISOString()).toBe("2026-12-11T13:15:00.000Z");
    const empty = parseEventForm("breastfeeding", { started_at: "2026-12-11T14:00", left_min: "0", right_min: "0" }, NOW);
    expect(empty.success).toBe(false);
  });

  it("refuse un sommeil qui finit avant de commencer ou dure plus de 16 h", () => {
    const reversed = parseEventForm("sleep", { started_at: "2026-12-11T14:00", ended_at: "2026-12-11T13:00", kind: "nap" }, NOW);
    expect(!reversed.success && reversed.fieldErrors.ended_at).toBeTruthy();
    const tooLong = parseEventForm("sleep", { started_at: "2026-12-10T08:00", ended_at: "2026-12-11T08:00", kind: "night" }, NOW);
    expect(!tooLong.success && tooLong.fieldErrors.ended_at).toEqual(["Durée maximale : 16 heures."]);
  });

  it("refuse une heure dans le futur et un type inconnu", () => {
    expect(parseEventForm("bath", { started_at: "2026-12-11T18:00" }, NOW).success).toBe(false);
    expect(parseEventForm("piege", { started_at: "2026-12-11T14:00" }, NOW).success).toBe(false);
  });
});

const ev = (type: BabyEventLike["type"], started_at: string, data: BabyEventLike["data"] = {}, ended_at: string | null = null): BabyEventLike => ({
  type,
  started_at,
  ended_at,
  data,
});

describe("résumés", () => {
  it.each([
    [ev("bottle", "2026-12-11T13:00:00Z", { volume_ml: 150, milk_type: "breast_milk" }), "150 ml · Lait maternel"],
    [ev("breastfeeding", "2026-12-11T13:00:00Z", { left_min: 10, right_min: 0 }, "2026-12-11T13:10:00Z"), "G 10 min"],
    [ev("sleep", "2026-12-11T12:00:00Z", { kind: "nap" }, "2026-12-11T13:20:00Z"), "Sieste · 1 h 20"],
    [ev("sleep", "2026-12-11T14:15:00Z", { kind: "nap" }), "Sieste en cours · 45 min"],
    [ev("diaper", "2026-12-11T13:00:00Z", { kind: "mixed" }), "Mixte"],
    [ev("temperature", "2026-12-11T13:00:00Z", { celsius: 37.8 }), "37,8 °C"],
  ])("%#", (event, expected) => {
    expect(summarizeEvent(event, NOW)).toBe(expected);
  });
});

describe("statistiques", () => {
  const events = [
    ev("bottle", "2026-12-10T07:00:00Z", { volume_ml: 120 }),
    ev("bottle", "2026-12-10T11:00:00Z", { volume_ml: 150 }),
    ev("breastfeeding", "2026-12-11T06:00:00Z", { left_min: 10, right_min: 8 }, "2026-12-11T06:18:00Z"),
    ev("diaper", "2026-12-10T22:30:00Z", { kind: "wet" }), // 23 h 30 à Paris → le 10
    ev("diaper", "2026-12-10T23:30:00Z", { kind: "dirty" }), // 0 h 30 à Paris → le 11
    // Nuit du 10 au 11 : 21 h → 6 h (heure de Paris) = 3 h le 10 et 6 h le 11
    ev("sleep", "2026-12-10T20:00:00Z", { kind: "night" }, "2026-12-11T05:00:00Z"),
    // Sieste en cours depuis 15 h (Paris) → 60 min à 16 h
    ev("sleep", "2026-12-11T14:00:00Z", { kind: "nap" }),
  ];
  const stats = dailyStats(events, ["2026-12-10", "2026-12-11"], NOW);

  it("répartit le sommeil sur les jours de Paris", () => {
    expect(stats.map((s) => s.sleepMin)).toEqual([180, 360 + 60]);
  });

  it("compte repas et couches par jour de Paris", () => {
    expect(stats[0]).toMatchObject({ bottleMl: 270, bottles: 2, feeds: 2, diapers: 1, wet: 1 });
    expect(stats[1]).toMatchObject({ breastfeeds: 1, breastfeedMin: 18, feeds: 1, diapers: 1, dirty: 1 });
  });

  it("calcule les moyennes sur les jours complets", () => {
    expect(periodAverages(stats, "2026-12-11")).toMatchObject({ days: 1, bottleMlPerDay: 270, feedsPerDay: 2 });
  });

  it("donne les jours de la période", () => {
    expect(periodDays("semaine", "2026-12-11")).toEqual([
      "2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11",
    ]);
    expect(periodDays("mois", "2026-12-11")).toHaveLength(30);
  });

  it("trouve le dernier repas", () => {
    expect(lastFeed(events)?.type).toBe("breastfeeding");
    expect(lastFeed([])).toBeNull();
  });
});

describe("chronomètre de biberon", () => {
  const running: BabyEventLike = { type: "bottle", started_at: "2026-12-11T14:50:00Z", ended_at: null, data: {} };
  const saved: BabyEventLike = { type: "bottle", started_at: "2026-12-11T14:00:00Z", ended_at: null, data: { volume_ml: 120, milk_type: "formula" } };
  const timed: BabyEventLike = { type: "bottle", started_at: "2026-12-11T13:00:00Z", ended_at: "2026-12-11T13:12:00Z", data: { volume_ml: 150, milk_type: "formula" } };

  it("distingue un biberon en cours d'un biberon saisi (tous deux sans fin)", () => {
    expect(isRunning(running)).toBe(true);
    expect(isRunning(saved)).toBe(false);
    expect(isRunning(timed)).toBe(false);
    expect(isRunning({ type: "sleep", ended_at: null, data: {} })).toBe(true);
  });

  it("résume un biberon en cours puis chronométré", () => {
    expect(summarizeEvent(running, NOW)).toBe("En cours · 10 min");
    expect(summarizeEvent(timed, NOW)).toBe("150 ml · Lait infantile · 12 min");
    expect(summarizeEvent(saved, NOW)).toBe("120 ml · Lait infantile");
  });

  it("durée facultative saisie à la main : devient l'heure de fin", () => {
    const r = parseEventForm("bottle", { started_at: "2026-12-11T14:30", volume_ml: "150", milk_type: "formula", duration_min: "15" }, NOW);
    expect(r.success && r.event).toEqual({
      type: "bottle",
      started_at: new Date("2026-12-11T13:30:00Z"),
      ended_at: new Date("2026-12-11T13:45:00Z"),
      data: { volume_ml: 150, milk_type: "formula" },
    });
    expect(parseEventForm("bottle", { started_at: "2026-12-11T14:30", volume_ml: "150", milk_type: "formula", duration_min: "0" }, NOW).success).toBe(false);
  });

  it("un biberon en cours n'entre pas dans les statistiques", () => {
    const day = dailyStats([running, saved], ["2026-12-11"], NOW)[0];
    expect(day.bottles).toBe(1);
    expect(day.bottleMl).toBe(120);
  });
});

describe("rang des biberons dans la journée", () => {
  it("1er, 2e… à partir de minuit à Paris, quel que soit l'ordre reçu", () => {
    const ranks = bottleRanks([
      { id: "c", type: "bottle", started_at: "2026-12-11T23:30:00Z" }, // 0 h 30 à Paris, le 12
      { id: "b", type: "bottle", started_at: "2026-12-11T12:00:00Z" },
      { id: "x", type: "diaper", started_at: "2026-12-11T09:00:00Z" },
      { id: "a", type: "bottle", started_at: "2026-12-11T06:00:00Z" },
      { id: "z", type: "bottle", started_at: "2026-12-10T22:30:00Z" }, // 23 h 30 à Paris, le 10
    ]);
    expect(ranks).toEqual({ z: 1, a: 1, b: 2, c: 1 });
    expect([1, 2, 3].map(ordinal)).toEqual(["1er", "2e", "3e"]);
  });
});
