import { describe, expect, it } from "vitest";
import { babySchema } from "@/lib/validation/baby";
import { diaperIntervalForAge, feedIntervalForAge, medianGapMin, nextDiaper, nextFeed } from "@/lib/tracking/rhythm";
import type { BabyEventLike } from "@/lib/tracking/events";

const at = (hhmm: string, day = "2026-12-10") => `${day}T${hhmm}:00.000Z`;
const bottle = (t: string): BabyEventLike => ({ type: "bottle", started_at: t, ended_at: null, data: { volume_ml: 120, milk_type: "formula" } });
const diaper = (t: string): BabyEventLike => ({ type: "diaper", started_at: t, ended_at: null, data: { kind: "wet" } });

describe("prochain repas et prochain change", () => {
  it("repère selon l'âge quand il y a trop peu d'historique", () => {
    expect(feedIntervalForAge(10)).toBe(150);
    expect(feedIntervalForAge(78)).toBe(180);
    expect(feedIntervalForAge(200)).toBe(240);
    expect(diaperIntervalForAge(10)).toBe(150);
    const r = nextFeed([bottle(at("16:18"))], 78);
    expect(r.source).toBe("age");
    expect(r.next?.toISOString()).toBe(at("19:18"));
  });

  it("aucun événement : pas d'heure prévue", () => {
    expect(nextFeed([], 78).next).toBe(null);
    expect(nextDiaper([], 78).next).toBe(null);
  });

  it("habitudes : écart médian, nuit et repas en deux fois ignorés", () => {
    const feeds = ["06:00", "09:30", "13:00", "13:20", "16:30", "20:00"].map((h) => bottle(at(h)));
    const r = nextFeed(feeds, 78);
    expect(r.source).toBe("habitudes");
    expect(r.intervalMin).toBe(210); // 3 h 30
    expect(r.next?.toISOString()).toBe(at("23:30"));
    // une nuit de 8 h ne compte pas
    expect(medianGapMin([at("20:00"), at("04:00", "2026-12-11")].map((t) => new Date(t)), { minGap: 45, maxGap: 360 })).toBe(null);
  });

  it("une tétée en cours ne compte pas, l'écart est borné entre 1 h 30 et 5 h", () => {
    const running: BabyEventLike = { type: "breastfeeding", started_at: at("21:00"), ended_at: null, data: {} };
    const feeds = ["08:00", "08:50", "09:40", "10:30"].map((h) => bottle(at(h)));
    const r = nextFeed([...feeds, running], 78);
    expect(r.intervalMin).toBe(90); // 50 min mesurées, ramenées à 1 h 30
    expect(r.next?.toISOString()).toBe(at("12:00"));
  });

  it("changes : rythme habituel des couches", () => {
    const r = nextDiaper(["07:00", "10:00", "13:00", "16:00"].map((h) => diaper(at(h))), 78);
    expect(r).toMatchObject({ source: "habitudes", intervalMin: 180 });
    expect(r.next?.toISOString()).toBe(at("19:00"));
  });

  it("écart réglé dans le profil : prioritaire sur les habitudes et l'âge", () => {
    const feeds = ["06:00", "09:30", "13:00", "16:30"].map((h) => bottle(at(h)));
    const r = nextFeed(feeds, 78, 120);
    expect(r).toMatchObject({ source: "reglage", intervalMin: 120 });
    expect(r.next?.toISOString()).toBe(at("18:30"));
    expect(nextDiaper([diaper(at("10:00"))], 78, 240).next?.toISOString()).toBe(at("14:00"));
    expect(nextFeed(feeds, 78, null).source).toBe("habitudes"); // vide = automatique
  });

  it("profil bébé : écart vide = automatique, seuls les choix proposés sont acceptés", () => {
    const base = { first_name: "Angélia", birth_date: "2026-09-23" };
    const ok = babySchema("2026-12-11").safeParse({ ...base, feed_interval_min: "180", diaper_interval_min: "" });
    expect(ok.success && ok.data.feed_interval_min).toBe(180);
    expect(ok.success && ok.data.diaper_interval_min).toBe(null);
    expect(babySchema("2026-12-11").safeParse({ ...base, feed_interval_min: "45" }).success).toBe(false);
    expect(babySchema("2026-12-11").safeParse({ ...base, diaper_interval_min: "abc" }).success).toBe(false);
  });
});
