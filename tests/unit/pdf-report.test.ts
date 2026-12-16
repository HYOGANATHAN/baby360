import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PdfDocument, textWidth, toWinAnsi, wrapText } from "@/lib/pdf/writer";
import type { Treatment } from "@/lib/health/treatments";
import { buildTrackingReport, drawTrackingReport, isReportDays, reportFileName, summarizeMedication } from "@/lib/report/tracking-report";
import { addDays } from "@/lib/time";
import { type DayStats, periodAverages } from "@/lib/tracking/stats";

const latin1 = (bytes: Uint8Array) => Array.from(bytes, (b) => String.fromCharCode(b)).join("");

/** Vérifie la structure : en-tête, fin, et chaque entrée xref pointe sur « n 0 obj ». */
function checkStructure(pdf: string) {
  expect(pdf.startsWith("%PDF-1.4\n")).toBe(true);
  expect(pdf.trimEnd().endsWith("%%EOF")).toBe(true);
  const startxref = Number(/startxref\n(\d+)\n%%EOF/.exec(pdf)![1]);
  expect(pdf.slice(startxref, startxref + 4)).toBe("xref");
  const [, count] = /xref\n0 (\d+)\n/.exec(pdf.slice(startxref))!;
  const entries = pdf.slice(startxref).split("\n").slice(3, 2 + Number(count));
  entries.forEach((entry, i) => expect(pdf.slice(Number(entry.slice(0, 10)), Number(entry.slice(0, 10)) + 12)).toMatch(new RegExp(`^${i + 1} 0 obj`)));
  for (const m of pdf.matchAll(/<< \/Length (\d+) >>\nstream\n/g)) {
    const start = m.index! + m[0].length;
    expect(pdf.slice(start + Number(m[1]), start + Number(m[1]) + 10)).toBe("\nendstream");
  }
}

const day = (d: string, over: Partial<DayStats> = {}): DayStats => ({
  day: d, bottleMl: 600, bottles: 4, breastfeeds: 2, breastfeedMin: 30, feeds: 6, sleepMin: 840, diapers: 7, wet: 4, dirty: 2, mixed: 1, ...over,
});

describe("générateur PDF", () => {
  it("encode les accents français en WinAnsi et mesure le texte", () => {
    expect(toWinAnsi("é à ç « » € … œ")).toEqual([0xe9, 0x20, 0xe0, 0x20, 0xe7, 0x20, 0xab, 0x20, 0xbb, 0x20, 0x80, 0x20, 0x85, 0x20, 0x9c]);
    expect(toWinAnsi("1\u202f000")).toEqual([0x31, 0xa0, 0x30, 0x30, 0x30]); // espace fine des nombres français
    expect(toWinAnsi("😀")).toEqual([0x3f]);
    expect(textWidth("Biberon", 10)).toBeCloseTo(34.46, 2);
    expect(textWidth("é", 10)).toBe(textWidth("e", 10));
    expect(wrapText("un deux trois quatre", textWidth("un deux", 10), 10)).toEqual(["un deux", "trois", "quatre"]);
  });

  it("document minimal valide, parenthèses et barres échappées", () => {
    const doc = new PdfDocument({ title: "Test (essai)" });
    doc.text(40, 40, "a (b) \\ c é");
    const pdf = latin1(doc.toBytes());
    checkStructure(pdf);
    expect(pdf).toContain("(a \\(b\\) \\\\ c \\351) Tj");
    expect(pdf).toContain("/Count 1");
  });
});

describe("rapport de suivi", () => {
  const today = "2026-12-11";
  const input = (n: number) => {
    const stats = Array.from({ length: n }, (_, i) => day(addDays(today, i - (n - 1))));
    return {
      baby: { first_name: "Léa", birth_date: "2026-09-23", sex: "female", birth_weight_kg: 3.42, birth_length_cm: 50 },
      stats,
      avg: periodAverages(stats, today),
      todayKey: today,
      growth: [
        { day: "2026-09-23", weight: 3.42, length: 50, head: null, birth: true },
        { day: "2026-11-02", weight: 5.1, length: 57, head: 39.5 },
      ],
      generatedAt: new Date("2026-12-11T15:30:00Z"),
    };
  };

  it("7 jours : titre, synthèse, jour en cours signalé, croissance avec courbes", () => {
    const bytes = buildTrackingReport(input(7));
    const pdf = latin1(bytes);
    checkStructure(pdf);
    expect(pdf).toContain("/Count 2");
    // Courbes poids et taille : zones OMS (surfaces), médiane en pointillés, mesures reliées et points
    expect(pdf).toContain("(Poids \\(kg\\)) Tj");
    expect(pdf).toContain("(Taille \\(cm\\)) Tj");
    expect(pdf.match(/ h f\n/g)?.length).toBeGreaterThanOrEqual(4);
    expect(pdf).toContain("[3 2] 0 d");
    expect(pdf.match(/ c f\n/g)?.length).toBe(4); // 2 mesures × 2 courbes
    expect(pdf).toContain("Zones de r\\351f\\351rence de l'OMS");
    expect(pdf).toContain("(Rapport de suivi de L\\351a) Tj");
    expect(pdf).toContain("aujourd'hui en cours");
    expect(pdf).toContain("\\(en cours\\)");
    expect(pdf).toContain("(Repas par jour) Tj");
    expect(pdf).toContain("(P\\351rim\\350tre cr\\342nien) Tj");
    expect(pdf).toContain("\\(naissance\\)");
    expect(pdf).toContain("(Page 1/2) Tj");
    expect(pdf).toContain("Document de suivi personnel");
    if (process.env.REPORT_SAMPLE) writeFileSync(process.env.REPORT_SAMPLE, bytes);
  });

  it("30 jours : le tableau continue sur les pages suivantes, numérotées", () => {
    const pdf = latin1(buildTrackingReport(input(30)));
    checkStructure(pdf);
    const pages = Number(pdf.match(/\/Count (\d+)/)?.[1]);
    expect(pages).toBeGreaterThanOrEqual(2);
    expect(pdf).toContain(`(Page ${pages}/${pages}) Tj`);
    expect(pdf.match(/\(dont selles\) Tj/g)?.length).toBe(2); // en-tête du tableau répété
  });

  it("bébé né pendant la période : « depuis la naissance », 1er du mois", () => {
    const stats = [day("2026-12-01"), day("2026-12-02")];
    const pdf = latin1(
      buildTrackingReport({
        ...input(2),
        baby: { first_name: "Tom", birth_date: "2026-12-01", sex: "male", birth_weight_kg: null, birth_length_cm: null },
        stats,
        avg: periodAverages(stats, "2026-12-02"),
        todayKey: "2026-12-02",
        growth: [],
      }),
    );
    expect(pdf).toContain("(Du 1er d\\351cembre 2026 au 2 d\\351cembre 2026 \\(2 jours, aujourd'hui en cours, depuis la naissance\\).) Tj");
    expect(pdf).toContain("(Aucune mesure enregistr\\351e.) Tj");
  });

  it("médicaments : prises notées / prévues, détail des prises, ponctuelles", () => {
    const vitD: Treatment = {
      id: "t1", name: "Vitamine D", dose: "1 goutte", starts_on: "2026-12-01", ends_on: null,
      morning: 1, noon: 0, evening: 1, morning_at: "08:00:00", noon_at: "12:00:00", evening_at: "19:00:00",
    };
    const later: Treatment = { ...vitD, id: "t2", name: "Fer", starts_on: "2026-12-20" };
    const ev = (at: string, data: Record<string, string>) => ({ type: "medication" as const, started_at: at, ended_at: null, data });
    const events = [
      ev("2026-12-10T07:05:00Z", { name: "Vitamine D", dose: "1 goutte", treatment_id: "t1", slot: "morning" }),
      ev("2026-12-10T07:06:00Z", { name: "Vitamine D", dose: "1 goutte", treatment_id: "t1", slot: "morning" }), // double clic
      ev("2026-12-11T07:00:00Z", { name: "Vitamine D", dose: "1 goutte", treatment_id: "t1", slot: "morning" }),
      ev("2026-12-11T09:30:00Z", { name: "Paracétamol", dose: "2,5 ml" }),
      ev("2026-12-01T09:30:00Z", { name: "Hors période" }),
      { type: "bottle" as const, started_at: "2026-12-11T08:00:00Z", ended_at: null, data: {} },
    ];
    // 11 décembre, 10 h 30 à Paris : prévues = 10 déc. matin + soir, 11 déc. matin = 3
    const med = summarizeMedication([vitD, later], events, ["2026-12-10", "2026-12-11"], new Date("2026-12-11T09:30:00Z"));
    expect(med.treatments).toEqual([
      { name: "Vitamine D", dose: "1 goutte", times: "Matin 08:00 · Soir 19:00", starts_on: "2026-12-01", ends_on: null, given: 2, planned: 3 },
    ]);
    expect(med.doses.map((d) => `${d.name}|${d.kind}`)).toEqual([
      "Paracétamol|Prise ponctuelle",
      "Vitamine D|Traitement · matin",
      "Vitamine D|Traitement · matin",
      "Vitamine D|Traitement · matin",
    ]);
    const bytes = buildTrackingReport({ ...input(7), medication: med });
    const pdf = latin1(bytes);
    checkStructure(pdf);
    expect(pdf).toContain("(M\\351dicaments) Tj");
    expect(pdf).toContain("(Vitamine D \\267 1 goutte) Tj");
    expect(pdf).toContain("(2 / 3) Tj");
    expect(pdf).toContain("(depuis le 1er d\\351c.) Tj");
    expect(pdf).toContain("(Prise ponctuelle) Tj");
    if (process.env.REPORT_SAMPLE) writeFileSync(process.env.REPORT_SAMPLE.replace(".pdf", "-med.pdf"), bytes);

    const empty = latin1(buildTrackingReport({ ...input(7), medication: { treatments: [], doses: [], more: 0 } }));
    expect(empty).toContain("(Aucun m\\351dicament not\\351 sur la p\\351riode.) Tj");
    expect(empty).toContain("/Count 2");
  });

  it("nom de fichier et durées acceptées", () => {
    expect(reportFileName("Léa-Rose", today)).toBe("rapport-suivi-lea-rose-2026-12-11.pdf");
    expect(reportFileName("😀", today)).toBe("rapport-suivi-bebe-2026-12-11.pdf");
    expect([7, 14, 30, "14"].every(isReportDays)).toBe(true);
    expect([1, 31, "x", null].some(isReportDays)).toBe(false);
  });
});

describe("aperçu du rapport (pages SVG)", () => {
  it("une image par page du PDF, même dessin, textes échappés", () => {
    const doc = new PdfDocument({ title: "Test" });
    doc.text(40, 60, "Lou <b>&\"moi\"", { size: 12, bold: true, align: "right", color: [0, 0.5, 1] });
    doc.rect(10, 20, 100, 30, [1, 0, 0]);
    doc.polyline([[0, 0], [10, 10]], [0, 0, 0], 1, [2, 2]);
    doc.addPage();
    doc.dot(5, 5, 2, [0, 0, 0]);
    const pages = doc.toSvgPages();
    expect(pages).toHaveLength(2);
    expect(pages[0]).toContain("Lou &lt;b&gt;&amp;&quot;moi&quot;");
    expect(pages[0]).not.toContain("<b>");
    expect(pages[0]).toContain('<rect x="10" y="20" width="100" height="30" fill="rgb(255,0,0)"/>');
    expect(pages[0]).toContain('stroke-dasharray="2 2"');
    expect(pages[1]).toContain('<circle cx="5" cy="5" r="2"');
  });

  it("rapport complet : autant de pages SVG que de pages PDF, sans script", () => {
    const base = drawTrackingReport({
      baby: { first_name: "Léa", birth_date: "2026-09-23", sex: "female", birth_weight_kg: 3.42, birth_length_cm: 50 },
      stats: [day("2026-12-10"), day("2026-12-11")],
      avg: periodAverages([day("2026-12-10"), day("2026-12-11")], "2026-12-11"),
      todayKey: "2026-12-11",
      growth: [],
      medication: { treatments: [], doses: [], more: 0 },
      generatedAt: new Date("2026-12-11T15:00:00Z"),
    });
    const pages = base.toSvgPages();
    expect(pages.length).toBe(base.pageCount);
    for (const svg of pages) {
      expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
      expect(svg).not.toMatch(/<script|on[a-z]+=/i);
    }
    expect(pages[0]).toContain("Rapport de suivi de Léa");
  });
});
