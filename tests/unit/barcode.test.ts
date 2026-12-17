import { describe, expect, it } from "vitest";
import { formatBarcode, gtinCheckDigit, isValidGtin, normalizeBarcode } from "@/lib/barcode/gtin";
import { decodeLuminance, rotate90 } from "@/lib/barcode/zxing";
import { diaperSize, formulaMlPerBox, guessCategory, packQuantity, parseOpenFactsProduct, safeImageUrl, stockNameFor } from "@/lib/barcode/product";

// EAN-13 dessiné en mémoire (niveaux de gris) : vérifie la lecture de bout en bout
const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const G = ["0100111", "0110011", "0011011", "0100001", "0011101", "0111001", "0000101", "0010001", "0001001", "0010111"];
const R = ["1110010", "1100110", "1101100", "1000010", "1011100", "1001110", "1010000", "1000100", "1001000", "1110100"];
const PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];
function ean13Image(code: string, module = 3, height = 80) {
  const d = [...code].map(Number);
  let bits = "101";
  for (let i = 1; i <= 6; i++) bits += (PARITY[d[0]][i - 1] === "L" ? L : G)[d[i]];
  bits += "01010";
  for (let i = 7; i <= 12; i++) bits += R[d[i]];
  bits += "101";
  const quiet = 12;
  const width = (bits.length + quiet * 2) * module;
  const gray = new Uint8ClampedArray(width * height).fill(255);
  for (let y = 0; y < height; y++)
    for (let b = 0; b < bits.length; b++)
      if (bits[b] === "1") for (let k = 0; k < module; k++) gray[y * width + (quiet + b) * module + k] = 20;
  return { gray, width, height };
}

describe("codes-barres produits", () => {
  it("clé de contrôle GS1, saisie avec espaces, codes refusés", () => {
    expect(isValidGtin("3017620422003")).toBe(true);
    expect(isValidGtin("3017620422004")).toBe(false);
    expect(normalizeBarcode(" 3 017620 422003 ")).toBe("3017620422003");
    expect(normalizeBarcode("3017620-422003")).toBe("3017620422003");
    expect(normalizeBarcode("96385074")).toBe("96385074"); // EAN-8
    expect(normalizeBarcode("12345")).toBeNull();
    expect(normalizeBarcode("abc")).toBeNull();
    expect(gtinCheckDigit("301762042200")).toBe(3);
    expect(formatBarcode("3017620422003")).toBe("3 017620 422003");
  });

  it("lit un EAN-13 dans une image, droite ou photographiée à la verticale", () => {
    const code = "8001090" + "33475";
    const full = code + gtinCheckDigit(code);
    const { gray, width, height } = ean13Image(full);
    expect(decodeLuminance(gray, width, height)).toBe(full);
    // vertical : tourné de trois quarts de tour, puis remis d'un quart de tour
    let v: Uint8ClampedArray = gray;
    let [w, h] = [width, height];
    for (let i = 0; i < 3; i++) {
      v = rotate90(v, w, h);
      [w, h] = [h, w];
    }
    expect(decodeLuminance(rotate90(v, w, h), h, w)).toBe(full);
    expect(decodeLuminance(new Uint8ClampedArray(200 * 50).fill(255), 200, 50)).toBeNull();
  });
});

describe("fiche produit (Open Food / Beauty / Products Facts)", () => {
  it("catégorie, taille de couches, unités par paquet, ml par boîte", () => {
    expect(guessCategory("Pampers Baby-Dry Couches Taille 3")).toBe("diapers");
    expect(guessCategory("WaterWipes lingettes bébé")).toBe("wipes");
    expect(guessCategory("Guigoz lait 1er âge en poudre en:infant-formulas")).toBe("formula");
    expect(guessCategory("Sérum physiologique unidoses")).toBe("hygiene");
    expect(guessCategory("Chocolat noir")).toBeNull();
    expect(diaperSize("Couches Baby Dry Taille 4 9-14 kg")).toBe("T4");
    expect(diaperSize("Couches T3")).toBe("T3");
    expect(packQuantity("52 couches", "diapers")).toBe(52);
    expect(packQuantity("4 x 64 lingettes", "wipes")).toBe(256);
    expect(packQuantity("", "diapers", "Couches Pampers x58")).toBe(58);
    expect(packQuantity("800 g", "formula")).toBe(1);
    expect(packQuantity("lot de 2 boîtes", "formula")).toBe(2);
    expect(packQuantity("30 unidoses de 5 ml", "hygiene")).toBe(30);
    expect(formulaMlPerBox("800 g")).toBe(5600);
    expect(formulaMlPerBox("1,2 kg")).toBe(8400);
    expect(formulaMlPerBox("6 x 25 cl")).toBeNull();
  });

  it("réponse de l'API → fiche ; produit absent ou image hors Open Facts refusés", () => {
    const json = {
      status: 1,
      product: {
        product_name_fr: "Baby-Dry Couches Taille 3",
        brands: "Pampers,Procter & Gamble",
        quantity: "52 couches",
        categories_tags: ["en:diapers"],
        image_front_small_url: "https://images.openproductsfacts.org/images/products/800/109/033/4757/front_fr.3.200.jpg",
      },
    };
    const p = parseOpenFactsProduct(json, "8001090334757", "openproductsfacts");
    expect(p).toMatchObject({ name: "Baby-Dry Couches Taille 3", brand: "Pampers", category: "diapers", packQuantity: 52, sizeLabel: "T3", mlPerUnit: null });
    expect(p?.imageUrl).toMatch(/^https:\/\/images\.openproductsfacts\.org\//);
    expect(stockNameFor(p!)).toBe("Pampers Baby-Dry Couches Taille 3");
    expect(parseOpenFactsProduct({ status: 0, status_verbose: "product not found" }, "1", "openfoodfacts")).toBeNull();
    expect(parseOpenFactsProduct({ status: 1, product: { product_name: "   " } }, "1", "openfoodfacts")).toBeNull();
    expect(safeImageUrl("http://images.openfoodfacts.org/a.jpg")).toBeNull();
    expect(safeImageUrl("https://openfoodfacts.org.exemple.test/a.jpg")).toBeNull();
    expect(safeImageUrl("javascript:alert(1)")).toBeNull();
    const milk = parseOpenFactsProduct({ status: 1, product: { product_name: "Lait 1er âge", brands: "Guigoz", quantity: "800 g", categories_tags: ["en:baby-milks"] } }, "7613287", "openfoodfacts");
    expect(milk).toMatchObject({ category: "formula", packQuantity: 1, mlPerUnit: 5600 });
  });
});
