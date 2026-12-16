import { describe, expect, it } from "vitest";
import { summarizeEvent, type BabyEventLike } from "@/lib/tracking/events";
import { parseEventForm } from "@/lib/tracking/parse-event";
import { parsePriseRows, readPrises } from "@/lib/tracking/prises";

const NOW = new Date("2026-12-11T23:30:00Z"); // 0 h 30 à Paris, le 12

describe("prises d'un biberon", () => {
  it("datées depuis le début, après minuit comprises", () => {
    const start = new Date("2026-12-11T22:40:00Z"); // 23 h 40 à Paris
    const r = parsePriseRows(
      [
        { time: "00:10", ml: "40" },
        { time: "23:40", ml: "90" },
      ],
      start,
    );
    expect(r).toEqual({
      ok: true,
      prises: [
        { at: "2026-12-11T22:40:00.000Z", ml: 90 },
        { at: "2026-12-11T23:10:00.000Z", ml: 40 },
      ],
    });
  });

  it("refuse une heure avant le début, une quantité vide ou un total trop grand", () => {
    const start = new Date("2026-12-11T13:00:00Z"); // 14 h à Paris
    expect(parsePriseRows([{ time: "13:30", ml: "60" }], start)).toEqual({ ok: false, error: "Prise 1 : l'heure est avant le début du biberon." });
    expect(parsePriseRows([{ time: "14:30", ml: "" }], start)).toEqual({ ok: false, error: "Prise 1 : quantité entre 1 et 400 ml." });
    expect(parsePriseRows([{ time: "", ml: "60" }], start)).toEqual({ ok: false, error: "Prise 1 : indiquez l'heure." });
    expect(parsePriseRows([{ time: "14:00", ml: "250" }, { time: "14:30", ml: "200" }], start)).toEqual({ ok: false, error: "Total des prises : 400 ml au maximum." });
  });

  it("formulaire : le total des prises devient la quantité du biberon", () => {
    const r = parseEventForm(
      "bottle",
      {
        started_at: "2026-12-11T23:40",
        volume_ml: "999",
        milk_type: "formula",
        prises: JSON.stringify([{ time: "23:40", ml: "90" }, { time: "00:10", ml: "60,0" }]),
      },
      NOW,
    );
    expect(r.success && r.event.data).toEqual({
      volume_ml: 150,
      milk_type: "formula",
      prises: [
        { at: "2026-12-11T22:40:00.000Z", ml: 90 },
        { at: "2026-12-11T23:10:00.000Z", ml: 60 },
      ],
    });
    // Une seule ligne : biberon simple, sans liste de prises
    const single = parseEventForm("bottle", { started_at: "2026-12-11T23:40", volume_ml: "120", milk_type: "formula", prises: "[]" }, NOW);
    expect(single.success && single.event.data).toEqual({ volume_ml: 120, milk_type: "formula" });
    const bad = parseEventForm("bottle", { started_at: "2026-12-11T23:40", volume_ml: "120", milk_type: "formula", prises: "{" }, NOW);
    expect(bad).toEqual({ success: false, fieldErrors: { prises: ["Prises illisibles."] } });
  });

  it("résumé et lecture tolérante", () => {
    const prises = [
      { at: "2026-12-11T13:00:00Z", ml: 90 },
      { at: "2026-12-11T13:40:00Z", ml: 60 },
    ];
    const done: BabyEventLike = { type: "bottle", started_at: "2026-12-11T13:00:00Z", ended_at: null, data: { volume_ml: 150, milk_type: "formula", prises } };
    expect(summarizeEvent(done, NOW)).toBe("150 ml en 2 prises · Lait infantile");
    const running: BabyEventLike = { type: "bottle", started_at: "2026-12-11T23:10:00Z", ended_at: null, data: { prises: [prises[0]] } };
    expect(summarizeEvent(running, NOW)).toBe("En cours · 20 min · 90 ml bu (1 prise)");
    expect(readPrises({ prises: [{ at: "nimporte", ml: 3 }, { at: "2026-12-11T13:00:00Z", ml: "90" }, null] })).toEqual([]);
  });
});
