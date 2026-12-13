import { describe, expect, it } from "vitest";
import { computeAge, formatAge } from "@/lib/baby/age";
import {
  addDays,
  formatDayRelative,
  formatDuration,
  formatElapsed,
  parisDayKey,
  parisLocalToDate,
  parisOffsetMinutes,
  toParisInputValue,
} from "@/lib/time";

describe("heure de Paris", () => {
  it("convertit une heure d'hiver et une heure d'été", () => {
    expect(parisLocalToDate("2026-12-11T14:30")?.toISOString()).toBe("2026-12-11T13:30:00.000Z");
    expect(parisLocalToDate("2026-07-01T08:00")?.toISOString()).toBe("2026-07-01T06:00:00.000Z");
    // Safari sur iPhone ajoute parfois les secondes (et millisecondes) aux champs datetime-local
    expect(parisLocalToDate("2026-12-11T14:30:00")?.toISOString()).toBe("2026-12-11T13:30:00.000Z");
    expect(parisLocalToDate("2026-12-11T14:30:45.123")?.toISOString()).toBe("2026-12-11T13:30:00.000Z");
    expect(parisLocalToDate("2026-12-11T14:30:4")).toBeNull();
  });

  it("gère les jours de changement d'heure", () => {
    // 29 mars 2026 : 2 h → 3 h ; 25 octobre 2026 : 3 h → 2 h
    expect(parisLocalToDate("2026-03-29T12:00")?.toISOString()).toBe("2026-03-29T10:00:00.000Z");
    expect(parisLocalToDate("2026-10-25T12:00")?.toISOString()).toBe("2026-10-25T11:00:00.000Z");
    expect(parisOffsetMinutes(new Date("2026-03-29T00:30:00Z"))).toBe(60);
    expect(parisOffsetMinutes(new Date("2026-03-29T01:30:00Z"))).toBe(120);
  });

  it("aller-retour avec un champ datetime-local", () => {
    const date = new Date("2026-12-11T23:45:00Z");
    expect(toParisInputValue(date)).toBe("2026-12-12T00:45");
    expect(parisLocalToDate(toParisInputValue(date))?.getTime()).toBe(date.getTime());
  });

  it("refuse les dates impossibles", () => {
    expect(parisLocalToDate("2026-02-31T10:00")).toBeNull();
    expect(parisLocalToDate("pas une date")).toBeNull();
  });

  it("calcule le jour parisien, pas le jour UTC", () => {
    expect(parisDayKey(new Date("2026-12-11T23:30:00Z"))).toBe("2026-12-12");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("formate durées et écarts", () => {
    expect(formatDuration(45)).toBe("45 min");
    expect(formatDuration(60)).toBe("1 h");
    expect(formatDuration(65)).toBe("1 h 05");
    const now = new Date("2026-12-11T12:00:00Z");
    expect(formatElapsed(new Date("2026-12-11T11:59:40Z"), now)).toBe("à l'instant");
    expect(formatElapsed(new Date("2026-12-11T09:45:00Z"), now)).toBe("il y a 2 h 15");
    expect(formatDayRelative("2026-12-10", "2026-12-11")).toBe("Hier");
    expect(formatDayRelative("2026-12-08", "2026-12-11")).toBe("Mardi 8 décembre");
  });
});

describe("âge de bébé", () => {
  it.each([
    ["2026-12-11", "Né aujourd'hui"],
    ["2026-12-10", "1 jour"],
    ["2026-11-25", "16 jours"],
    ["2026-09-28", "2 mois et 13 jours"],
    ["2026-10-11", "2 mois"],
    ["2025-10-11", "14 mois"],
    ["2024-10-01", "2 ans et 2 mois"],
  ])("né le %s → %s", (birth, expected) => {
    expect(formatAge(birth, "2026-12-11")).toBe(expected);
  });

  it("gère les fins de mois (né un 31)", () => {
    expect(computeAge("2026-01-31", "2026-02-28")).toMatchObject({ months: 1, days: 0 });
    expect(computeAge("2026-01-31", "2026-02-27")).toMatchObject({ months: 0, days: 27 });
  });

  it("refuse une naissance future", () => {
    expect(formatAge("2026-12-20", "2026-12-11")).toBe("Pas encore né");
  });
});
