import { describe, expect, it } from "vitest";
import { type HealthDraft, HEALTH_VOICE_EXAMPLES, parseHealthVoice } from "@/lib/voice/health";

// Vendredi 11 décembre 2026, 16:00 à Paris
const NOW = new Date("2026-12-11T15:00:00Z");
const drafts = (text: string): HealthDraft[] => {
  const r = parseHealthVoice(text, NOW);
  if (!r.ok) throw new Error(r.message);
  return r.drafts;
};
const one = (text: string) => {
  const d = drafts(text);
  expect(d).toHaveLength(1);
  return d[0];
};

describe("saisie vocale santé", () => {
  it("vaccins : nom, date, fait ou prévu", () => {
    expect(one("vaccin hexavalent aujourd'hui")).toMatchObject({
      kind: "vaccination",
      title: "Hexavalent (DTCaP-Hib-HepB)",
      occurred_on: "2026-12-11",
      status: "done",
    });
    expect(one("Rappel ROR prévu le 15 mars")).toMatchObject({
      title: "ROR (rougeole, oreillons, rubéole) (rappel)",
      occurred_on: "2027-03-15",
      status: "planned",
    });
    expect(one("vaccin contre la grippe hier")).toMatchObject({ title: "Grippe", occurred_on: "2026-12-10", status: "done" });
    expect(one("vaccin pneumocoque le 2 novembre")).toMatchObject({ occurred_on: "2026-11-02", status: "done" });
    expect(one("vaccin méningocoque B dans 2 semaines")).toMatchObject({ title: "Méningocoque B", occurred_on: "2026-12-25", status: "planned" });
  });

  it("plusieurs vaccins : une fiche chacun, même date", () => {
    const d = drafts("Vaccin hexavalent et pneumocoque aujourd'hui");
    expect(d.map((x) => [x.title, x.occurred_on])).toEqual([
      ["Hexavalent (DTCaP-Hib-HepB)", "2026-12-11"],
      ["Pneumocoque", "2026-12-11"],
    ]);
  });

  it("traitements : nom, posologie, état", () => {
    expect(one("Amoxicilline 5 ml matin et soir pendant 7 jours")).toMatchObject({
      kind: "medication",
      title: "Amoxicilline",
      details: "5 ml · matin et soir · pendant 7 jours",
      status: "active",
    });
    expect(one("traitement Augmentin arrêté hier")).toMatchObject({ title: "Augmentin", status: "stopped", occurred_on: "2026-12-10" });
    expect(one("Doliprane 2,5 ml toutes les 6 heures si fièvre")).toMatchObject({ title: "Doliprane", details: "2,5 ml · toutes les 6 heures" });
    expect(one("Zymad 1 dose le matin").details).toBe("1 dose · le matin");
    expect(one("une crème pour l'eczéma")).toMatchObject({ kind: "medication", title: "Crème" });
  });

  it("allergies", () => {
    expect(one("Allergie aux protéines de lait de vache")).toMatchObject({ kind: "allergy", title: "Protéines de lait de vache (APLV)", status: "active" });
    expect(one("allergique à l'arachide, réaction avec des plaques")).toMatchObject({ title: "Arachide", details: "Avec des plaques" });
    expect(one("intolérance au gluten depuis le 3/11")).toMatchObject({ title: "Gluten", occurred_on: "2026-11-03" });
  });

  it("phrase libre : note", () => {
    expect(one("Le pédiatre dit que la courbe de poids est bonne")).toMatchObject({
      kind: "note",
      title: "Le pédiatre dit que la courbe de poids est bonne",
      occurred_on: "2026-12-11",
      status: null,
    });
    expect(one("Note : premières dents en bas").title).toBe("Premières dents en bas");
    const long = one(`Note ${"très ".repeat(40)}long`);
    expect(long.title.length).toBeLessThanOrEqual(120);
    expect(long.details).toMatch(/long$/);
  });

  it("plusieurs fiches de types différents", () => {
    const d = drafts("vaccin hexavalent hier, puis Doliprane 2,5 ml si fièvre et allergie aux œufs");
    expect(d.map((x) => [x.kind, x.title, x.occurred_on])).toEqual([
      ["vaccination", "Hexavalent (DTCaP-Hib-HepB)", "2026-12-10"],
      ["medication", "Doliprane", "2026-12-10"],
      ["allergy", "Œufs", "2026-12-10"],
    ]);
  });

  it("résumés lisibles, exemples compris, phrase vide refusée", () => {
    expect(one("vaccin hexavalent aujourd'hui").summary).toBe("Vaccin · Hexavalent (DTCaP-Hib-HepB) · fait · aujourd'hui");
    for (const example of HEALTH_VOICE_EXAMPLES) expect(parseHealthVoice(example, NOW).ok).toBe(true);
    expect(parseHealthVoice("  ", NOW).ok).toBe(false);
  });
});
