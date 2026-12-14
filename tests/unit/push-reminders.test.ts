import { describe, expect, it } from "vitest";
import { isAllowedPushEndpoint } from "@/lib/push/endpoints";
import { type TickBaby, type TickEvent, type TickTreatment, dueReminders } from "@/lib/push/reminders";

// Lina, 2 mois : un repas toutes les 3 h et un change toutes les 2 h (réglés dans son profil)
const baby: TickBaby = { id: "b1", first_name: "Lina", birth_date: "2026-10-01", feed_interval_min: 180, diaper_interval_min: 120, user_ids: ["u1", "u2"] };
const ev = (type: TickEvent["type"], at: string, extra: Partial<TickEvent> = {}): TickEvent => ({
  baby_id: "b1", type, started_at: at, ended_at: null, treatment_id: null, slot: null, volume_ml: type === "bottle" ? 120 : null, ...extra,
});
const vitD: TickTreatment = {
  id: "t1", baby_id: "b1", name: "Vitamine D", dose: "1 goutte", starts_on: "2026-12-01", ends_on: null,
  morning: 0, noon: 0, evening: 1, morning_at: "08:00:00", noon_at: "12:00:00", evening_at: "19:00:00",
};
// Biberon à 10 h 00 (Paris, UTC+1) : prochain repas à 13 h 00 ; change à 10 h 30 : prochain à 12 h 30
const events = [ev("bottle", "2026-12-14T09:00:00Z"), ev("diaper", "2026-12-14T09:30:00Z")];
const at = (paris: string) => new Date(`2026-12-14T${paris}:00+01:00`);
const run = (now: Date, extra: TickEvent[] = [], treatments: TickTreatment[] = []) => dueReminders({ babies: [baby], events: [...events, ...extra], treatments, now });

describe("rappels à envoyer", () => {
  it("repas : 10 min avant, puis 10 min après si rien n'est noté", () => {
    expect(run(at("12:49")).filter((r) => r.kind === "feed")).toEqual([]);
    const before = run(at("12:50")).find((r) => r.kind === "feed")!;
    expect(before.key).toBe("feed-avant:b1:2026-12-14T12:00");
    expect(before.message).toMatchObject({ title: "Repas de Lina dans 10 min", body: "Biberon ou tétée prévu vers 13:00.", url: "/tableau-de-bord" });
    expect(before.userIds).toEqual(["u1", "u2"]);
    expect(run(at("13:05")).filter((r) => r.kind === "feed")).toEqual([]); // entre les deux : rien
    const after = run(at("13:12")).find((r) => r.kind === "feed")!;
    expect(after.key).toBe("feed-apres:b1:2026-12-14T12:00");
    expect(after.message.title).toBe("Repas de Lina : 10 min de retard");
    // Repas noté à 13 h 05 : plus de relance, le prochain est à 16 h 05
    expect(run(at("13:12"), [ev("bottle", "2026-12-14T12:05:00Z")]).filter((r) => r.kind === "feed")).toEqual([]);
  });

  it("tâche en retard : rappel envoyé dans les 15 min, jamais au-delà", () => {
    expect(run(at("12:58")).some((r) => r.key.startsWith("feed-avant"))).toBe(true);
    expect(run(at("13:24")).some((r) => r.key.startsWith("feed-apres"))).toBe(true);
    expect(run(at("13:26")).some((r) => r.kind === "feed")).toBe(false);
  });

  it("change : mêmes règles, et biberon en cours (sans quantité) ignoré", () => {
    expect(run(at("12:20")).find((r) => r.kind === "diaper")?.message.title).toBe("Change de Lina dans 10 min");
    expect(run(at("12:40")).find((r) => r.kind === "diaper")?.message.title).toBe("Change de Lina : 10 min de retard");
    // Biberon commencé à 12 h 30 sans quantité : en cours, ne compte pas encore comme repas
    expect(run(at("12:50"), [ev("bottle", "2026-12-14T11:30:00Z", { volume_ml: null })]).some((r) => r.key === "feed-avant:b1:2026-12-14T12:00")).toBe(true);
  });

  it("médicament : 20 min avant la prise, pas si elle est déjà donnée", () => {
    expect(run(at("18:39"), [], [vitD]).filter((r) => r.kind === "medication")).toEqual([]);
    const med = run(at("18:40"), [], [vitD]).find((r) => r.kind === "medication")!;
    expect(med.key).toBe("med:t1:2026-12-14:evening");
    expect(med.message).toMatchObject({ title: "Vitamine D dans 20 min", body: "Prise du soir de Lina à 19:00 (1 goutte)." });
    const given = ev("medication", "2026-12-14T17:35:00Z", { treatment_id: "t1", slot: "evening" });
    expect(run(at("18:45"), [given], [vitD]).filter((r) => r.kind === "medication")).toEqual([]);
    expect(run(at("19:00"), [], [vitD]).filter((r) => r.kind === "medication")).toEqual([]); // l'heure est passée
  });

  it("aucun destinataire, aucune activité : aucun rappel", () => {
    expect(dueReminders({ babies: [{ ...baby, user_ids: null }], events, treatments: [], now: at("12:50") })).toEqual([]);
    expect(dueReminders({ babies: [baby], events: [], treatments: [], now: at("12:50") })).toEqual([]);
  });
});

describe("adresses des services de notification", () => {
  it("accepte les services des navigateurs, refuse le reste", () => {
    for (const ok of [
      "https://fcm.googleapis.com/fcm/send/abc",
      "https://updates.push.services.mozilla.com/wpush/v2/abc",
      "https://wns2-par02p.notify.windows.com/w/?token=abc",
      "https://web.push.apple.com/abc",
    ]) expect(isAllowedPushEndpoint(ok, false), ok).toBe(true);
    for (const ko of [
      "http://fcm.googleapis.com/x",
      "https://fcm.googleapis.com:8443/x",
      "https://evil.example/fcm.googleapis.com",
      "https://fcm.googleapis.com.evil.example/x",
      "https://user:pw@fcm.googleapis.com/x",
      "http://127.0.0.1:9999/x",
      "pas une adresse",
    ]) expect(isAllowedPushEndpoint(ko, false), ko).toBe(false);
    expect(isAllowedPushEndpoint("http://127.0.0.1:9999/x", true)).toBe(true);
  });
});
