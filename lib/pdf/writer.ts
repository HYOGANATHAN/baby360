/**
 * Petit générateur PDF sans dépendance : pages A4, texte en Helvetica et
 * Helvetica-Bold (polices standard de tout lecteur PDF, encodage WinAnsi :
 * accents français, « », €, … pris en charge), rectangles et traits.
 * Coordonnées en points, origine en haut à gauche (converties pour le PDF).
 */

export const A4 = { width: 595.28, height: 841.89 } as const;

export type Rgb = readonly [number, number, number];
export const hex = (value: string): Rgb => {
  const v = value.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255) as unknown as Rgb;
};

// ---------------------------------------------------------------------------
// Encodage WinAnsi (cp1252) et largeurs des glyphes (métriques AFM Adobe)
// ---------------------------------------------------------------------------

const CP1252_EXTRA: Record<string, number> = {
  "€": 0x80, "‚": 0x82, "„": 0x84, "…": 0x85, "Œ": 0x8c, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94,
  "•": 0x95, "–": 0x96, "—": 0x97, "™": 0x99, "œ": 0x9c, "Ÿ": 0x9f,
  " ": 0xa0, " ": 0x20, " ": 0x20, "−": 0x2d,
};

/** Octets WinAnsi d'une chaîne ; caractère non représentable → « ? ». */
export function toWinAnsi(text: string): number[] {
  const out: number[] = [];
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    if (CP1252_EXTRA[ch] !== undefined) out.push(CP1252_EXTRA[ch]);
    else if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff)) out.push(code);
    else out.push(0x3f);
  }
  return out;
}

// Largeurs (1/1000 em) des caractères 32 à 126.
const HELV = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
  278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667,
  611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833,
  556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const HELV_BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
  333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667,
  611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889,
  611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];
const SPECIAL_WIDTH: Record<number, [number, number]> = {
  0x80: [556, 556], 0x85: [1000, 1000], 0x8c: [1000, 1000], 0x91: [222, 278], 0x92: [222, 278], 0x93: [333, 500], 0x94: [333, 500],
  0x95: [350, 350], 0x96: [556, 556], 0x97: [1000, 1000], 0x9c: [944, 944], 0xa0: [278, 278], 0xab: [556, 556], 0xbb: [556, 556],
  0xb0: [400, 400], 0xb7: [278, 278], 0xd7: [584, 584], 0xc6: [1000, 1000], 0xe6: [889, 889], 0xdf: [611, 611],
};

function glyphWidth(byte: number, bold: boolean): number {
  if (byte >= 32 && byte <= 126) return (bold ? HELV_BOLD : HELV)[byte - 32];
  const special = SPECIAL_WIDTH[byte];
  if (special) return special[bold ? 1 : 0];
  if (byte >= 0xc0) {
    // Lettre accentuée : largeur de la lettre de base.
    const base = String.fromCharCode(byte).normalize("NFD").charCodeAt(0);
    if (base >= 32 && base <= 126) return (bold ? HELV_BOLD : HELV)[base - 32];
  }
  return 556;
}

export function textWidth(text: string, size: number, bold = false): number {
  return (toWinAnsi(text).reduce((sum, b) => sum + glyphWidth(b, bold), 0) * size) / 1000;
}

/** Coupe un texte en lignes d'au plus `maxWidth` points. */
export function wrapText(text: string, maxWidth: number, size: number, bold = false): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/ +/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && textWidth(candidate, size, bold) > maxWidth) {
        lines.push(line);
        line = word;
      } else line = candidate;
    }
    lines.push(line);
  }
  return lines;
}

function pdfString(text: string): string {
  let out = "(";
  for (const b of toWinAnsi(text)) {
    if (b === 0x28 || b === 0x29 || b === 0x5c) out += `\\${String.fromCharCode(b)}`;
    else if (b < 0x20 || b > 0x7e) out += `\\${b.toString(8).padStart(3, "0")}`;
    else out += String.fromCharCode(b);
  }
  return `${out})`;
}

const num = (v: number) => (Math.round(v * 100) / 100).toString();
const color = (c: Rgb) => c.map(num).join(" ");

// Aperçu : chaque page est aussi dessinée en SVG (affichée en image, sans lecteur PDF).
const svgColor = (c: Rgb) => `rgb(${c.map((v) => Math.round(v * 255)).join(",")})`;
const svgPoints = (points: readonly (readonly [number, number])[]) => points.map(([x, y]) => `${num(x)},${num(y)}`).join(" ");
const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ---------------------------------------------------------------------------
// Document
// ---------------------------------------------------------------------------

export type TextOptions = { size?: number; bold?: boolean; color?: Rgb; align?: "left" | "right" | "center" };

export class PdfDocument {
  private pages: string[][] = [];
  private current: string[] = [];
  private svgPages: string[][] = [];
  private svg: string[] = [];
  readonly width = A4.width;
  readonly height = A4.height;

  constructor(private readonly info: { title: string; author?: string }) {
    this.addPage();
  }

  get pageCount() {
    return this.pages.length;
  }

  addPage() {
    this.current = [];
    this.pages.push(this.current);
    this.svg = [];
    this.svgPages.push(this.svg);
  }

  /** Revient sur une page déjà créée (pied de page « Page 1/3 » écrit à la fin). */
  usePage(index: number) {
    this.current = this.pages[index];
    this.svg = this.svgPages[index];
  }

  /** Texte sur une ligne ; `y` = ligne de base, depuis le haut de la page. */
  text(x: number, y: number, value: string, { size = 10, bold = false, color: c = [0, 0, 0], align = "left" }: TextOptions = {}) {
    const w = align === "left" ? 0 : textWidth(value, size, bold);
    const left = align === "right" ? x - w : align === "center" ? x - w / 2 : x;
    this.current.push(`BT ${color(c)} rg /${bold ? "F2" : "F1"} ${num(size)} Tf ${num(left)} ${num(this.height - y)} Td ${pdfString(value)} Tj ET`);
    // Même position que le PDF (largeur Helvetica calculée), rétrécie si la police de l'appareil est plus large.
    const width = textWidth(value, size, bold);
    this.svg.push(
      `<text x="${num(left)}" y="${num(y)}" font-size="${num(size)}"${bold ? ' font-weight="bold"' : ""} fill="${svgColor(c)}"` +
        `${width > 0 ? ` textLength="${num(width)}" lengthAdjust="spacingAndGlyphs"` : ""}>${xml(value)}</text>`,
    );
  }

  rect(x: number, y: number, w: number, h: number, fill: Rgb) {
    this.current.push(`${color(fill)} rg ${num(x)} ${num(this.height - y - h)} ${num(w)} ${num(h)} re f`);
    this.svg.push(`<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" fill="${svgColor(fill)}"/>`);
  }

  line(x1: number, y1: number, x2: number, y2: number, stroke: Rgb, width = 0.5) {
    this.current.push(`${color(stroke)} RG ${num(width)} w ${num(x1)} ${num(this.height - y1)} m ${num(x2)} ${num(this.height - y2)} l S`);
    this.svg.push(`<line x1="${num(x1)}" y1="${num(y1)}" x2="${num(x2)}" y2="${num(y2)}" stroke="${svgColor(stroke)}" stroke-width="${num(width)}"/>`);
  }

  /** Surface fermée remplie (zones des courbes de croissance). */
  polygon(points: readonly (readonly [number, number])[], fill: Rgb) {
    if (points.length < 3) return;
    const path = points.map(([x, y], i) => `${num(x)} ${num(this.height - y)} ${i === 0 ? "m" : "l"}`).join(" ");
    this.current.push(`${color(fill)} rg ${path} h f`);
    this.svg.push(`<polygon points="${svgPoints(points)}" fill="${svgColor(fill)}"/>`);
  }

  /** Ligne brisée ; dash : pointillés [trait, espace]. */
  polyline(points: readonly (readonly [number, number])[], stroke: Rgb, width = 1, dash?: [number, number]) {
    if (points.length < 2) return;
    const path = points.map(([x, y], i) => `${num(x)} ${num(this.height - y)} ${i === 0 ? "m" : "l"}`).join(" ");
    this.current.push(`${color(stroke)} RG ${num(width)} w 1 J 1 j ${dash ? `[${dash.map(num).join(" ")}] 0 d ` : ""}${path} S${dash ? " [] 0 d" : ""}`);
    this.svg.push(
      `<polyline points="${svgPoints(points)}" fill="none" stroke="${svgColor(stroke)}" stroke-width="${num(width)}" stroke-linecap="round" stroke-linejoin="round"` +
        `${dash ? ` stroke-dasharray="${dash.map(num).join(" ")}"` : ""}/>`,
    );
  }

  /** Disque plein (point de mesure), approché par 4 courbes de Bézier. */
  dot(x: number, y: number, r: number, fill: Rgb) {
    const k = 0.5523 * r;
    const cy = this.height - y;
    this.current.push(
      `${color(fill)} rg ${num(x + r)} ${num(cy)} m ` +
        `${num(x + r)} ${num(cy + k)} ${num(x + k)} ${num(cy + r)} ${num(x)} ${num(cy + r)} c ` +
        `${num(x - k)} ${num(cy + r)} ${num(x - r)} ${num(cy + k)} ${num(x - r)} ${num(cy)} c ` +
        `${num(x - r)} ${num(cy - k)} ${num(x - k)} ${num(cy - r)} ${num(x)} ${num(cy - r)} c ` +
        `${num(x + k)} ${num(cy - r)} ${num(x + r)} ${num(cy - k)} ${num(x + r)} ${num(cy)} c f`,
    );
    this.svg.push(`<circle cx="${num(x)}" cy="${num(y)}" r="${num(r)}" fill="${svgColor(fill)}"/>`);
  }

  /**
   * Pages en SVG autonomes (aperçu affiché en image : aucun script possible,
   * textes échappés). Même dessin que le PDF, police Helvetica ou équivalente.
   */
  toSvgPages(): string[] {
    return this.svgPages.map(
      (ops) =>
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${num(this.width)} ${num(this.height)}" width="${num(this.width)}" height="${num(this.height)}" ` +
        `font-family="Helvetica, Arial, 'Liberation Sans', sans-serif"><rect width="100%" height="100%" fill="#fff"/>${ops.join("")}</svg>`,
    );
  }

  /** Fichier PDF 1.4 complet (objets, table xref, trailer). */
  toBytes(): Uint8Array {
    const objects: string[] = [];
    const add = (body: string) => objects.push(body) - 1 + 1; // numéro d'objet (1-based)
    const catalog = add("");
    const pagesObj = add("");
    const font1 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    const font2 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    const kids: number[] = [];
    for (const ops of this.pages) {
      const content = ops.join("\n");
      const stream = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
      kids.push(
        add(
          `<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 ${num(this.width)} ${num(this.height)}] ` +
            `/Resources << /Font << /F1 ${font1} 0 R /F2 ${font2} 0 R >> >> /Contents ${stream} 0 R >>`,
        ),
      );
    }
    objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
    objects[pagesObj - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`;
    const now = new Date();
    const stamp = `D:${now.toISOString().replace(/[-:T]/g, "").slice(0, 14)}Z`;
    const infoObj = add(
      `<< /Title ${pdfString(this.info.title)} /Producer (Baby 360) /Creator (Baby 360)` +
        `${this.info.author ? ` /Author ${pdfString(this.info.author)}` : ""} /CreationDate (${stamp}) >>`,
    );

    // Tout le contenu est en ASCII (octets > 126 échappés en octal) : 1 caractère = 1 octet.
    let out = "%PDF-1.4\n%âãÏÓ\n";
    const offsets: number[] = [];
    objects.forEach((body, i) => {
      offsets.push(out.length);
      out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    });
    const xref = out.length;
    out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (const o of offsets) out += `${String(o).padStart(10, "0")} 00000 n \n`;
    out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info ${infoObj} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return Uint8Array.from(out, (ch) => ch.charCodeAt(0));
  }
}
