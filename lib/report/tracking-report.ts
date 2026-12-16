/**
 * Rapport de suivi en PDF : profil du bébé, synthèse de la période, tableau
 * jour par jour, dernières mesures de croissance et médicaments. Fonction pure (données en
 * entrée, octets PDF en sortie) : testable sans base ni navigateur.
 */
import { formatAge } from "@/lib/baby/age";
import { type GrowthMeasure, growthCurve } from "@/lib/growth/curves";
import { PdfDocument, hex, textWidth, wrapText } from "@/lib/pdf/writer";
import { formatDate as formatDateBase, formatDuration, formatTime } from "@/lib/time";
import { SLOT_LABELS, type Treatment, dosesOn, isSlot, slotTimesLabel } from "@/lib/health/treatments";
import { parisDayKey } from "@/lib/time";
import type { BabyEventLike } from "@/lib/tracking/events";
import type { DayStats, PeriodTotals } from "@/lib/tracking/stats";

export const REPORT_DAYS = [7, 14, 30] as const;
export type ReportDays = (typeof REPORT_DAYS)[number];
export const isReportDays = (v: unknown): v is ReportDays => REPORT_DAYS.includes(Number(v) as ReportDays);

export type ReportInput = {
  baby: {
    first_name: string;
    birth_date: string;
    sex: string | null;
    birth_weight_kg: number | null;
    birth_length_cm: number | null;
    /** Terme prévu : âge corrigé des courbes pour un bébé né avant terme. */
    due_date?: string | null;
  };
  stats: DayStats[];
  avg: PeriodTotals;
  todayKey: string;
  growth: { day: string; weight: number | null; length: number | null; head: number | null; birth?: boolean }[];
  /** Absent : section non affichée (anciens appels). */
  medication?: ReportMedication;
  generatedAt: Date;
};

/** Médicaments de la période : traitements (prises notées / prévues) et détail des prises. */
export type ReportMedication = {
  treatments: { name: string; dose: string | null; times: string; starts_on: string; ends_on: string | null; given: number; planned: number }[];
  doses: { at: string; name: string; dose: string | null; kind: string }[];
  /** Prises plus anciennes non reprises dans le détail. */
  more: number;
};

/** Nombre de prises détaillées au plus dans le rapport. */
export const REPORT_MAX_DOSES = 40;

/**
 * Synthèse pure des médicaments sur les jours du rapport : pour chaque traitement,
 * prises notées et prises prévues jusqu'à maintenant ; puis les prises, les plus récentes d'abord.
 */
export function summarizeMedication(treatments: Treatment[], events: BabyEventLike[], days: string[], now: Date): ReportMedication {
  const inPeriod = new Set(days);
  const meds = events
    .filter((e) => e.type === "medication" && inPeriod.has(parisDayKey(new Date(e.started_at))))
    .sort((a, b) => b.started_at.localeCompare(a.started_at));
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const rows = treatments
    .filter((t) => days.some((d) => dosesOn(t, d).length > 0))
    .map((t) => {
      const planned = days.flatMap((d) => dosesOn(t, d)).filter((d) => d.at <= now).length;
      // Une prise par moment et par jour (deux clics simultanés ne comptent qu'une fois)
      const given = new Set(meds.filter((e) => e.data.treatment_id === t.id).map((e) => `${parisDayKey(new Date(e.started_at))}-${String(e.data.slot)}`)).size;
      return { name: t.name, dose: t.dose, times: slotTimesLabel(t), starts_on: t.starts_on, ends_on: t.ends_on, given, planned };
    });
  const doses = meds.map((e) => ({
    at: e.started_at,
    name: str(e.data.name) ?? "Médicament",
    dose: str(e.data.dose),
    kind: str(e.data.treatment_id) ? `Traitement${isSlot(e.data.slot) ? ` · ${SLOT_LABELS[e.data.slot].toLowerCase()}` : ""}` : "Prise ponctuelle",
  }));
  return { treatments: rows, doses: doses.slice(0, REPORT_MAX_DOSES), more: Math.max(0, doses.length - REPORT_MAX_DOSES) };
}

const INK = hex("#1e2a2e");
const MUTED = hex("#4f5d63");
const BRAND = hex("#0d6f6d");
const BRAND_SOFT = hex("#ddf4f2");
const ZEBRA = hex("#f4f8f8");
const RULE = hex("#cde2e2");
const WHITE = hex("#ffffff");
const BAND_OUTER = hex("#e2f3f1");
const BAND_INNER = hex("#c2e5e1");
const MEDIAN = hex("#5fa9a2");
const CARD_TONES = [hex("#ddeffa"), hex("#e9e3f7"), hex("#f8dce6"), hex("#f6eedc")];

const M = 40; // marge
const BOTTOM = 70; // réservé au pied de page
/** « 1er novembre 2026 » (ordinal français pour le premier du mois). */
const formatDate = (key: string) => formatDateBase(key).replace(/^1 /, "1er ");
const fr = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
const kg = (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} kg`;
const dayFormatter = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
/** « sam. 5 déc. » (le mois lève l'ambiguïté sur 30 jours). */
const dayLabel = (key: string) => dayFormatter.format(new Date(`${key}T12:00:00Z`));
const shortDate = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
const sum = (stats: DayStats[], key: keyof Omit<DayStats, "day">) => stats.reduce((acc, s) => acc + s[key], 0);

/** Nom de fichier sûr : rapport-suivi-lina-2026-12-11.pdf */
export function reportFileName(firstName: string, todayKey: string): string {
  const slug = firstName
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `rapport-suivi-${slug || "bebe"}-${todayKey}.pdf`;
}

type Column = { title: string; x: number; align: "left" | "right" };

export function buildTrackingReport(input: ReportInput): Uint8Array {
  return drawTrackingReport(input).toBytes();
}

/** Rapport dessiné : PDF (toBytes) et aperçu page par page (toSvgPages). */
export function drawTrackingReport(input: ReportInput): PdfDocument {
  const { baby, stats, avg, todayKey, growth, medication, generatedAt } = input;
  const first = stats[0]?.day ?? todayKey;
  const last = stats.at(-1)?.day ?? todayKey;
  const doc = new PdfDocument({ title: `Rapport de suivi de ${baby.first_name}`, author: "Baby 360" });
  const W = doc.width;
  let y = 0;

  const newPage = () => {
    doc.addPage();
    y = 48;
  };
  const ensure = (space: number, onBreak?: () => void) => {
    if (y + space > doc.height - BOTTOM) {
      newPage();
      onBreak?.();
    }
  };
  const heading = (title: string) => {
    ensure(40);
    y += 24;
    doc.text(M, y, title, { size: 13, bold: true, color: INK });
    y += 6;
    doc.line(M, y, W - M, y, RULE, 1);
    y += 14;
  };
  const paragraph = (value: string, size = 9.5, colorValue = MUTED) => {
    for (const line of wrapText(value, W - 2 * M, size)) {
      ensure(size + 4);
      doc.text(M, y, line, { size, color: colorValue });
      y += size + 4;
    }
  };

  // --- Bandeau et titre ------------------------------------------------------
  doc.rect(0, 0, W, 64, BRAND);
  doc.text(M, 38, "Baby 360", { size: 16, bold: true, color: WHITE });
  doc.text(W - M, 38, "Rapport de suivi", { size: 11, color: WHITE, align: "right" });
  y = 102;
  doc.text(M, y, `Rapport de suivi de ${baby.first_name}`, { size: 20, bold: true, color: INK });
  y += 20;
  const partial = last === todayKey && stats.length > 1;
  paragraph(
    `Du ${formatDate(first)} au ${formatDate(last)} (${stats.length} jour${stats.length > 1 ? "s" : ""}${partial ? ", aujourd'hui en cours" : ""}${first === baby.birth_date ? ", depuis la naissance" : ""}).`,
    10.5,
    INK,
  );
  const birth = [
    `né${baby.sex === "female" ? "e" : ""} le ${formatDate(baby.birth_date)}`,
    baby.birth_weight_kg ? kg(baby.birth_weight_kg) : null,
    baby.birth_length_cm ? `${fr(baby.birth_length_cm)} cm` : null,
  ]
    .filter(Boolean)
    .join(", ");
  paragraph(`Âge : ${formatAge(baby.birth_date, todayKey)} · ${birth}.`);

  // --- Synthèse --------------------------------------------------------------
  heading("Synthèse");
  const cards = [
    ["Repas par jour", fr(avg.feedsPerDay)],
    ["Biberon par jour", `${avg.bottleMlPerDay} ml`],
    ["Sommeil par jour", formatDuration(avg.sleepMinPerDay)],
    ["Couches par jour", fr(avg.diapersPerDay)],
  ] as const;
  const gap = 10;
  const cardW = (W - 2 * M - gap * 3) / 4;
  ensure(60);
  cards.forEach(([label, value], i) => {
    const x = M + i * (cardW + gap);
    doc.rect(x, y, cardW, 52, CARD_TONES[i]);
    doc.text(x + 10, y + 18, label, { size: 8.5, color: MUTED });
    doc.text(x + 10, y + 40, value, { size: 16, bold: true, color: INK });
  });
  y += 66;
  const bottles = sum(stats, "bottles");
  const breast = sum(stats, "breastfeeds");
  const ml = sum(stats, "bottleMl");
  paragraph(
    `Moyennes sur ${avg.days} jour${avg.days > 1 ? "s" : ""} complet${avg.days > 1 ? "s" : ""}${partial ? " (aujourd'hui exclu)" : ""}. ` +
      `Sur toute la période : ${sum(stats, "feeds")} repas (${bottles} biberon${bottles > 1 ? "s" : ""}` +
      `${ml ? `, ${ml >= 1000 ? `${fr(ml / 1000)} L` : `${ml} ml`}` : ""} ; ${breast} tétée${breast > 1 ? "s" : ""}` +
      `${sum(stats, "breastfeedMin") ? `, ${formatDuration(sum(stats, "breastfeedMin"))}` : ""}), ` +
      `${formatDuration(sum(stats, "sleepMin"))} de sommeil et ${sum(stats, "diapers")} couches ` +
      `(${sum(stats, "wet")} mouillées, ${sum(stats, "dirty")} selles, ${sum(stats, "mixed")} mixtes).`,
  );

  // --- Jour par jour ---------------------------------------------------------
  heading("Jour par jour");
  const cols: Column[] = [
    { title: "Jour", x: M + 6, align: "left" },
    { title: "Repas", x: 232, align: "right" },
    { title: "Biberon", x: 300, align: "right" },
    { title: "Tétées", x: 362, align: "right" },
    { title: "Sommeil", x: 432, align: "right" },
    { title: "Couches", x: 494, align: "right" },
    { title: "dont selles", x: W - M - 6, align: "right" },
  ];
  const rowH = 16;
  const tableHeader = () => {
    doc.rect(M, y, W - 2 * M, rowH + 2, BRAND_SOFT);
    for (const c of cols) doc.text(c.x, y + 12, c.title, { size: 8.5, bold: true, color: BRAND, align: c.align });
    y += rowH + 2;
  };
  const row = (cells: string[], { bold = false, zebra = false } = {}) => {
    ensure(rowH, tableHeader);
    if (zebra) doc.rect(M, y, W - 2 * M, rowH, ZEBRA);
    cells.forEach((cell, i) => doc.text(cols[i].x, y + 11.5, cell, { size: 9, bold, color: INK, align: cols[i].align }));
    y += rowH;
  };
  ensure(rowH * 3);
  tableHeader();
  stats.forEach((s, i) =>
    row(
      [
        `${dayLabel(s.day)}${s.day === todayKey ? " (en cours)" : ""}`,
        String(s.feeds),
        s.bottleMl ? `${s.bottleMl} ml` : "–",
        s.breastfeeds ? `${s.breastfeeds}${s.breastfeedMin ? ` · ${s.breastfeedMin} min` : ""}` : "–",
        s.sleepMin ? formatDuration(s.sleepMin) : "–",
        String(s.diapers),
        String(s.dirty + s.mixed),
      ],
      { zebra: i % 2 === 1 },
    ),
  );
  ensure(rowH + 2);
  doc.line(M, y, W - M, y, RULE, 1);
  row(["Moyenne par jour", fr(avg.feedsPerDay), `${avg.bottleMlPerDay} ml`, "", formatDuration(avg.sleepMinPerDay), fr(avg.diapersPerDay), ""], {
    bold: true,
  });

  // --- Croissance ------------------------------------------------------------
  heading("Croissance");
  const sex = baby.sex === "male" || baby.sex === "female" ? baby.sex : null;
  /** Courbe d'une mesure (zones OMS et mesures du bébé) dans le cadre (x0, top, w, h) ; false si aucune mesure. */
  const growthChart = (x0: number, top: number, w: number, h: number, measure: Extract<GrowthMeasure, "weight" | "length">) => {
    const points = growth.flatMap((g) => {
      const value = measure === "weight" ? g.weight : g.length;
      return value === null ? [] : [{ day: g.day, value }];
    });
    const title = measure === "weight" ? "Poids (kg)" : "Taille (cm)";
    doc.text(x0, top + 10, title, { size: 10, bold: true, color: INK });
    if (points.length === 0) {
      doc.text(x0, top + 30, "Aucune mesure.", { size: 9, color: MUTED });
      return false;
    }
    const curve = growthCurve({ measure, sex, birthDate: baby.birth_date, dueDate: baby.due_date ?? null, points, todayKey });
    const values = curve.rows.flatMap((r) => [r.outer?.[0], r.outer?.[1], r.baby]).filter((v): v is number => v !== undefined && Number.isFinite(v));
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const step = measure === "weight" ? (hi - lo > 12 ? 2 : 1) : hi - lo > 40 ? 10 : 5;
    const yMin = Math.floor(lo / step) * step;
    const yMax = Math.max(yMin + step, Math.ceil(hi / step) * step);
    const [px0, px1, py0, py1] = [x0 + 26, x0 + w - 4, top + 20, top + h - 16];
    const X = (age: number) => px0 + ((age - curve.xMin) / (curve.xMax - curve.xMin || 1)) * (px1 - px0);
    const Y = (v: number) => py1 - ((v - yMin) / (yMax - yMin)) * (py1 - py0);

    for (let v = yMin; v <= yMax + 1e-9; v += step) {
      doc.line(px0, Y(v), px1, Y(v), RULE, 0.4);
      doc.text(px0 - 4, Y(v) + 2.5, fr(v), { size: 7, color: MUTED, align: "right" });
    }
    const span = curve.xMax - curve.xMin;
    const tick = span <= 6 ? 1 : span <= 12 ? 2 : span <= 24 ? 3 : 6;
    for (let m = Math.ceil(curve.xMin / tick) * tick; m <= curve.xMax; m += tick) {
      doc.line(X(m), py1, X(m), py1 + 3, MUTED, 0.5);
      doc.text(X(m), py1 + 11, m === 0 ? "0" : `${m} m`, { size: 7, color: MUTED, align: "center" });
    }

    const ref = curve.rows.filter((r) => r.outer && r.inner && r.p50 !== undefined && r.age >= curve.xMin && r.age <= curve.xMax);
    if (ref.length > 1) {
      const band = (pick: (r: (typeof ref)[number]) => [number, number]) =>
        doc.polygon([...ref.map((r) => [X(r.age), Y(pick(r)[1])] as const), ...[...ref].reverse().map((r) => [X(r.age), Y(pick(r)[0])] as const)], BAND_OUTER);
      band((r) => r.outer!);
      doc.polygon(
        [...ref.map((r) => [X(r.age), Y(r.inner![1])] as const), ...[...ref].reverse().map((r) => [X(r.age), Y(r.inner![0])] as const)],
        BAND_INNER,
      );
      doc.polyline(ref.map((r) => [X(r.age), Y(r.p50!)] as const), MEDIAN, 0.8, [3, 2]);
    }
    doc.line(px0, py1, px1, py1, MUTED, 0.6);
    const mine = curve.rows.filter((r) => r.baby !== undefined).map((r) => [X(r.age), Y(r.baby!)] as const);
    doc.polyline(mine, BRAND, 1.6);
    for (const [x, y2] of mine) doc.dot(x, y2, 2.4, BRAND);
    return true;
  };

  if (growth.length > 0) {
    const chartW = (W - 2 * M - 18) / 2;
    const chartH = 175;
    ensure(chartH + 40);
    growthChart(M, y, chartW, chartH, "weight");
    growthChart(M + chartW + 18, y, chartW, chartH, "length");
    y += chartH + 8;
    paragraph(
      sex
        ? `Zones de référence de l'OMS : 3e–97e percentile (clair) et 15e–85e (foncé), médiane en pointillés. Points : mesures de ${baby.first_name}${baby.due_date ? " (âge corrigé si né avant terme)" : ""}. Âge en mois.`
        : `Sexe non renseigné dans le profil : pas de zones de référence. Points : mesures de ${baby.first_name}. Âge en mois.`,
      8,
    );
    y += 6;
  }

  const recent = growth.slice(-10);
  if (recent.length === 0) {
    paragraph("Aucune mesure enregistrée.");
  } else {
    const gcols: Column[] = [
      { title: "Date", x: M + 6, align: "left" },
      { title: "Poids", x: 300, align: "right" },
      { title: "Taille", x: 400, align: "right" },
      { title: "Périmètre crânien", x: W - M - 6, align: "right" },
    ];
    const gHeader = () => {
      doc.rect(M, y, W - 2 * M, rowH + 2, BRAND_SOFT);
      for (const c of gcols) doc.text(c.x, y + 12, c.title, { size: 8.5, bold: true, color: BRAND, align: c.align });
      y += rowH + 2;
    };
    ensure(rowH * 3);
    gHeader();
    recent.forEach((g, i) => {
      ensure(rowH, gHeader);
      if (i % 2 === 1) doc.rect(M, y, W - 2 * M, rowH, ZEBRA);
      const cells = [
        `${formatDate(g.day)}${g.birth ? " (naissance)" : ""}`,
        g.weight !== null ? kg(g.weight) : "–",
        g.length !== null ? `${fr(g.length)} cm` : "–",
        g.head !== null ? `${fr(g.head)} cm` : "–",
      ];
      cells.forEach((cell, j) => doc.text(gcols[j].x, y + 11.5, cell, { size: 9, color: INK, align: gcols[j].align }));
      y += rowH;
    });
    if (growth.length > recent.length) {
      y += 13;
      paragraph(`${growth.length - recent.length} mesure(s) plus ancienne(s) non reprise(s).`, 8.5);
    }
  }

  // --- Médicaments -----------------------------------------------------------
  if (medication) {
    heading("Médicaments");
    const year = todayKey.slice(0, 4);
    const short = (key: string) => shortDate.format(new Date(`${key}T12:00:00Z`)).replace(/^1 /, "1er ") + (key.slice(0, 4) !== year ? ` ${key.slice(0, 4)}` : "");
    /** Coupe un texte trop long pour sa colonne (« … »). */
    const fit = (value: string, width: number, size = 9) => {
      if (textWidth(value, size) <= width) return value;
      let s = value;
      while (s.length > 1 && textWidth(`${s}…`, size) > width) s = s.slice(0, -1);
      return `${s.trimEnd()}…`;
    };
    const table = (cols: (Column & { width: number })[], rows: string[][]) => {
      const header = () => {
        doc.rect(M, y, W - 2 * M, rowH + 2, BRAND_SOFT);
        for (const c of cols) doc.text(c.x, y + 12, c.title, { size: 8.5, bold: true, color: BRAND, align: c.align });
        y += rowH + 2;
      };
      ensure(rowH * 3);
      header();
      rows.forEach((cells, i) => {
        ensure(rowH, header);
        if (i % 2 === 1) doc.rect(M, y, W - 2 * M, rowH, ZEBRA);
        cells.forEach((cell, j) => doc.text(cols[j].x, y + 11.5, fit(cell, cols[j].width), { size: 9, color: INK, align: cols[j].align }));
        y += rowH;
      });
    };

    if (medication.treatments.length === 0 && medication.doses.length === 0) {
      paragraph("Aucun médicament noté sur la période.");
    } else {
      if (medication.treatments.length > 0) {
        table(
          [
            { title: "Traitement", x: M + 6, align: "left", width: 160 },
            { title: "Heures", x: 212, align: "left", width: 150 },
            { title: "Période", x: 368, align: "left", width: 120 },
            { title: "Prises notées", x: W - M - 6, align: "right", width: 60 },
          ],
          medication.treatments.map((t) => [
            t.dose ? `${t.name} · ${t.dose}` : t.name,
            t.times,
            t.ends_on ? `du ${short(t.starts_on)} au ${short(t.ends_on)}` : `depuis le ${short(t.starts_on)}`,
            `${t.given} / ${t.planned}`,
          ]),
        );
        y += 13; // ligne de base sous le tableau
        paragraph("Prises notées sur la période / prises prévues jusqu'à maintenant.", 8.5);
      }
      if (medication.doses.length > 0) {
        y += 8;
        table(
          [
            { title: "Date", x: M + 6, align: "left", width: 120 },
            { title: "Médicament", x: 170, align: "left", width: 160 },
            { title: "Dose", x: 336, align: "left", width: 100 },
            { title: "Type", x: W - M - 6, align: "right", width: 110 },
          ],
          medication.doses.map((d) => [`${dayLabel(parisDayKey(new Date(d.at)))} ${formatTime(new Date(d.at))}`, d.name, d.dose ?? "–", d.kind]),
        );
        if (medication.more > 0) {
          y += 13;
          paragraph(`${medication.more} prise(s) plus ancienne(s) non reprise(s).`, 8.5);
        }
      }
    }
  }

  // --- Pieds de page ---------------------------------------------------------
  const footer = `Généré le ${formatDate(todayKey)} à ${formatTime(generatedAt)} avec Baby 360. Document de suivi personnel, établi à partir des saisies du foyer : il ne remplace pas un avis médical.`;
  const total = doc.pageCount;
  for (let p = 0; p < total; p++) {
    doc.usePage(p);
    const fy = doc.height - 46;
    doc.line(M, fy, W - M, fy, RULE, 0.75);
    const pageLabel = `Page ${p + 1}/${total}`;
    const lines = wrapText(footer, W - 2 * M - textWidth(pageLabel, 8) - 20, 7.5);
    lines.forEach((l, i) => doc.text(M, fy + 14 + i * 10, l, { size: 7.5, color: MUTED }));
    doc.text(W - M, fy + 14, pageLabel, { size: 8, color: MUTED, align: "right" });
  }
  return doc;
}
