import { describe, expect, it } from "vitest";
import { normalizeSpeech, parseVoice, parseVoiceAll, splitActivities, VOICE_EXAMPLES } from "@/lib/voice/parse";

// Jeudi 11 décembre 2026, 16:00 à Paris (UTC+1)
const NOW = new Date("2026-12-11T15:00:00Z");
const parse = (text: string, now = NOW) => {
  const r = parseVoice(text, now);
  if (!r.ok) throw new Error(`non compris : ${text} (${r.message})`);
  return r.draft;
};

describe("normalisation de la parole", () => {
  it("nombres en lettres, unités, accents", () => {
    expect(normalizeSpeech("Biberon de cent vingt millilitres à quatorze heures trente")).toBe(" biberon de 120 ml a 14 h 30 ");
    expect(normalizeSpeech("quatre-vingt-dix ml")).toBe(" 90 ml ");
    expect(normalizeSpeech("trente-huit virgule cinq")).toBe(" 38,5 ");
    expect(normalizeSpeech("trente huit cinq")).toBe(" 38 5 ");
    expect(normalizeSpeech("une demi-heure")).toBe(" 30 min ");
    expect(normalizeSpeech("14h30, 120ml")).toBe(" 14 h 30 120 ml ");
    expect(normalizeSpeech("midi et demi")).toBe(" 12 h 30 ");
  });
});

describe("interprétation des phrases", () => {
  it("biberon : quantité et heure", () => {
    const d = parse("Biberon de 120 ml à 14 h 30");
    expect(d).toMatchObject({ type: "bottle", started_at: "2026-12-11T14:30", data: { volume_ml: 120, milk_type: "formula" } });
    expect(d.summary).toBe("Biberon · 120 ml · à 14:30");
    expect(parse("il a bu cent cinquante millilitres de lait maternel").data).toEqual({ volume_ml: 150, milk_type: "breast_milk" });
    expect(parse("bib de 90").data.volume_ml).toBe(90);
    expect(parse("biberon 12 cl").data.volume_ml).toBe(120);
  });

  it("heure sans précision : la plus récente passée, sinon hier", () => {
    expect(parse("biberon 120 ml à 3 h").started_at).toBe("2026-12-11T15:00");
    expect(parse("biberon 120 ml à 9 h du matin").started_at).toBe("2026-12-11T09:00");
    expect(parse("biberon à 22 h").started_at).toBe("2026-12-10T22:00");
    expect(parse("biberon hier à 23 h").started_at).toBe("2026-12-10T23:00");
    expect(parse("biberon à midi").started_at).toBe("2026-12-11T12:00");
    expect(parse("biberon à 16 h 05").started_at).toBe("2026-12-11T16:00"); // un peu en avance : maintenant
    expect(parse("biberon 120 ml").started_at).toBe("2026-12-11T16:00");
  });

  it("il y a…", () => {
    expect(parse("couche il y a 20 minutes").started_at).toBe("2026-12-11T15:40");
    expect(parse("biberon il y a une heure et demie").started_at).toBe("2026-12-11T14:30");
    expect(parse("biberon il y a une demi-heure").started_at).toBe("2026-12-11T15:30");
  });

  it("couche : contenu", () => {
    expect(parse("Couche pipi et caca il y a 10 minutes")).toMatchObject({ type: "diaper", data: { kind: "mixed" }, started_at: "2026-12-11T15:50" });
    expect(parse("change, juste pipi").data.kind).toBe("wet");
    expect(parse("couche avec des selles").data.kind).toBe("dirty");
    expect(parse("couche mixte").data.kind).toBe("mixed");
    expect(parse("couche").data).toEqual({});
  });

  it("sommeil : plage, durée, nuit", () => {
    expect(parse("Sieste de 13 h à 14 h 30")).toMatchObject({
      type: "sleep",
      started_at: "2026-12-11T13:00",
      ended_at: "2026-12-11T14:30",
      data: { kind: "nap" },
    });
    expect(parse("dodo de 1 h à 2 h 30")).toMatchObject({ started_at: "2026-12-11T13:00", ended_at: "2026-12-11T14:30" });
    expect(parse("nuit de 22 h à 6 h", new Date("2026-12-11T07:00:00Z"))).toMatchObject({
      started_at: "2026-12-10T22:00",
      ended_at: "2026-12-11T06:00",
      data: { kind: "night" },
    });
    expect(parse("elle a dormi deux heures")).toMatchObject({ started_at: "2026-12-11T14:00", ended_at: "2026-12-11T16:00" });
    expect(parse("il s'est réveillé à 15 h après une sieste de 1 h 30")).toMatchObject({
      started_at: "2026-12-11T13:30",
      ended_at: "2026-12-11T15:00",
    });
    expect(parse("il s'est endormi à 15 h")).toMatchObject({ started_at: "2026-12-11T15:00", ended_at: "2026-12-11T16:00" });
    expect(parse("il s'est couché à 15 h").type).toBe("sleep"); // pas une couche
  });

  it("tétée : côtés", () => {
    expect(parse("Tétée 10 minutes à gauche et 5 à droite").data).toEqual({ left_min: 10, right_min: 5 });
    expect(parse("sein droit pendant 8 minutes").data).toEqual({ left_min: 0, right_min: 8 });
    expect(parse("tétée de 15 minutes").data).toEqual({ left_min: 15, right_min: 0 });
    expect(parse("tétée").data).toEqual({});
  });

  it("température, médicament, tire-lait, repas, bain, note", () => {
    expect(parse("Température 38,2").data).toEqual({ celsius: 38.2 });
    expect(parse("il a trente huit cinq de fièvre").data).toEqual({ celsius: 38.5 });
    expect(parse("Doliprane 2,5 ml à 20 h", new Date("2026-12-11T20:00:00Z"))).toMatchObject({
      type: "medication",
      started_at: "2026-12-11T20:00",
      data: { name: "Doliprane", dose: "2,5 ml" },
    });
    expect(parse("tire-lait 100 ml 15 minutes côté gauche").data).toEqual({ volume_ml: 100, duration_min: 15, side: "left" });
    expect(parse("Il a mangé de la purée de carotte à 12 h")).toMatchObject({ type: "solid_food", data: { food: "Purée de carotte" } });
    expect(parse("compote de pomme").data.food).toBe("Compote de pomme");
    expect(parse("bain à 18 h", new Date("2026-12-11T19:00:00Z"))).toMatchObject({ type: "bath", started_at: "2026-12-11T18:00" });
    expect(parse("Note : premier sourire").data.text).toBe("Premier sourire");
  });

  it("le premier mot-clé décide de l'activité", () => {
    expect(parse("biberon cette nuit à 3 h", new Date("2026-12-11T07:00:00Z")).type).toBe("bottle");
    expect(parse("tire lait 80 ml").type).toBe("pumping");
  });

  it("phrase non reconnue ou vide", () => {
    expect(parseVoice("il fait beau", NOW)).toMatchObject({ ok: false });
    expect(parseVoice("   ", NOW)).toMatchObject({ ok: false });
  });

  it("les exemples affichés sont tous compris", () => {
    for (const example of VOICE_EXAMPLES) expect(parseVoice(example, new Date("2026-12-11T21:00:00Z")).ok).toBe(true);
  });
});

describe("plusieurs activités dans une phrase", () => {
  const all = (text: string, now = NOW) => {
    const r = parseVoiceAll(text, now);
    if (!r.ok) throw new Error(`non compris : ${text}`);
    return r.drafts;
  };

  it("découpe sur les liaisons et les mots-clés", () => {
    expect(splitActivities("Biberon de 120 ml et couche pipi à 14 h")).toEqual(["Biberon de 120 ml", "couche pipi à 14 h"]);
    expect(splitActivities("tétée 10 minutes à gauche et 5 à droite, puis couche mixte")).toEqual([
      "tétée 10 minutes à gauche et 5 à droite",
      "couche mixte",
    ]);
    expect(splitActivities("biberon 120 ml couche pipi")).toEqual(["biberon 120 ml", "couche pipi"]);
    expect(splitActivities("dodo entre 22 h et 6 h et biberon 150 ml")).toEqual(["dodo entre 22 h et 6 h", "biberon 150 ml"]);
  });

  it("ne découpe pas une seule activité", () => {
    expect(splitActivities("couche pipi et caca")).toHaveLength(1);
    expect(splitActivities("tire-lait 100 ml")).toHaveLength(1);
    expect(splitActivities("biberon de lait maternel")).toHaveLength(1);
    expect(splitActivities("biberon cette nuit à 3 h")).toHaveLength(1);
    expect(splitActivities("il s'est couché à 20 h")).toHaveLength(1);
  });

  it("heure dite une fois : valable pour toutes", () => {
    const drafts = all("À 7 h biberon de 150 ml et couche mixte");
    expect(drafts.map((d) => [d.type, d.started_at])).toEqual([
      ["bottle", "2026-12-11T07:00"],
      ["diaper", "2026-12-11T07:00"],
    ]);
    expect(drafts[0].data.volume_ml).toBe(150);
    expect(drafts[1].data.kind).toBe("mixed");
    expect(all("biberon de 120 ml et couche pipi à 14 h").map((d) => d.started_at)).toEqual(["2026-12-11T14:00", "2026-12-11T14:00"]);
  });

  it("heures différentes, trois activités", () => {
    const drafts = all("biberon 90 ml à 13 h, sieste de 13 h 30 à 15 h puis couche selles il y a 5 minutes");
    expect(drafts.map((d) => d.type)).toEqual(["bottle", "sleep", "diaper"]);
    expect(drafts[1]).toMatchObject({ started_at: "2026-12-11T13:30", ended_at: "2026-12-11T15:00" });
    expect(drafts[2]).toMatchObject({ started_at: "2026-12-11T15:55", data: { kind: "dirty" } });
  });

  it("une seule activité : même résultat que parseVoice", () => {
    expect(all("Température 38,2")).toEqual([(parseVoice("Température 38,2", NOW) as { draft: unknown }).draft]);
    expect(parseVoiceAll("il fait beau", NOW).ok).toBe(false);
  });
});

describe("phrases telles que les dictées les écrivent", () => {
  it("heure « 14:30 » (iPhone), température « 38°5 »", () => {
    expect(parse("biberon de 120 mL à 14:30").started_at).toBe("2026-12-11T14:30");
    expect(parse("38°5 de fièvre").data.celsius).toBe(38.5);
    expect(normalizeSpeech("à 9:05")).toBe(" a 9 h 05 ");
  });

  it("couche sale = selles ; tétée sans côté : durée sans « gauche » dans le résumé", () => {
    expect(parse("Couche sale").data.kind).toBe("dirty");
    const t = parse("Allaitement 20 min");
    expect(t.summary).toBe("Tétée · 20 min · à 16:00");
    expect(t.data).toMatchObject({ left_min: 20, right_min: 0 });
  });

  it("endormi le soir : nuit, sans réveil inventé", () => {
    const d = parse("Dodo à 20h");
    expect(d.data.kind).toBe("night");
    expect(d.started_at).toBe("2026-12-10T20:00");
    expect(d.ended_at ?? null).toBeNull();
    expect(parse("sieste à 14 h").data.kind).toBe("nap");
  });
});
