import { describe, expect, it } from "vitest";
import { diaperFits, diaperSizeForWeight, diaperSizeOf, diaperWeightRange, mergeOffers, packCount, packKg, parseGrocerySearch } from "@/lib/catalog/azlabs";
import { diaperTarget } from "@/lib/catalog/diaper-target";
import { readFileSync } from "node:fs";
import path from "node:path";
import { STORE_LOGOS, storeLogo, storeSlug } from "@/lib/catalog/store-logos";

const product = (over: Record<string, unknown>) => ({
  store: "fr_leclerc",
  storeName: "E.Leclerc",
  productId: "1",
  name: "Lait 1er âge",
  price: 12.5,
  inStock: true,
  promotions: [],
  url: "https://www.e.leclerc/produit/1",
  size: "800 g",
  ...over,
});

describe("prix en supermarché (AZ Labs)", () => {
  it("garde les offres avec un prix, ruptures confirmées en dernier, puis du moins cher au plus cher", () => {
    const offers = parseGrocerySearch({
      query: "lait 1er âge",
      currency: "EUR",
      stores: ["fr_leclerc", "fr_auchan", "fr_carrefour"],
      errors: {},
      products: [
        product({ storeName: "Carrefour", price: 13.9, oldPrice: 15.2, promotions: ["-10 %"] }),
        product({ storeName: "Auchan", price: 11.2, inStock: false, stockState: "out_of_stock" }),
        product({ storeName: "Lidl", price: 14.1, inStock: false }),
        product({ storeName: "E.Leclerc", price: 12.5 }),
        product({ storeName: "Monoprix", price: null }),
        product({ storeName: "E.Leclerc", price: 12.5 }),
      ],
    });
    expect(offers?.map((o) => [o.store, o.priceEur])).toEqual([
      ["E.Leclerc", 12.5],
      ["Carrefour", 13.9],
      ["Lidl", 14.1],
      ["Auchan", 11.2],
    ]);
    expect(offers?.[1]).toMatchObject({ oldPriceEur: 15.2, promotion: "-10 %", size: "800 g", unitPrice: null });
    expect(offers?.[2].stock).toBe("unknown");
    expect(offers?.[3].stock).toBe("out_of_stock");
  });

  it("n'accepte que des liens https, et se replie sur le lien de l'enseigne", () => {
    const [a, b, c] = parseGrocerySearch({
      products: [
        product({ price: 1, url: "javascript:alert(1)", retailerUrl: "https://www.carrefour.fr" }),
        product({ price: 2, url: "http://exemple.test/x" }),
        product({ price: 3, url: null }),
      ],
    })!;
    expect(a.url).toBe("https://www.carrefour.fr");
    expect(b.url).toBeNull();
    expect(c.url).toBeNull();
  });

  it("ignore les produits mal formés et refuse une autre devise ou une réponse inattendue", () => {
    expect(parseGrocerySearch({ products: [{ name: "x" }, product({ price: -1 })] })).toEqual([]);
    expect(parseGrocerySearch({ currency: "ZAR", products: [product({})] })).toBeNull();
    expect(parseGrocerySearch({ error: "unauthorized" })).toBeNull();
    expect(parseGrocerySearch("<html>")).toBeNull();
  });

  it("classe les couches au prix de la couche, pas au prix du paquet", () => {
    const offers = parseGrocerySearch(
      {
        currency: "EUR",
        products: [
          product({ storeName: "E.Leclerc", name: "Couches Pampers Baby Dry Taille 4 9-14kg x45", price: 16.79 }),
          product({ storeName: "Carrefour", name: "Couches Taille 4 8-16kg CARREFOUR BABY Le paquet de 26 couches", price: 7.83 }),
          product({ storeName: "Auchan", name: "Couches taille 4", price: 5 }),
        ],
      },
      { unit: "couche" },
    )!;
    expect(offers.map((o) => [o.store, o.unitPrice && Math.round(o.unitPrice.eur * 1000) / 1000])).toEqual([
      ["Carrefour", 0.301],
      ["E.Leclerc", 0.373],
      ["Auchan", null],
    ]);
    expect(offers[0]).toMatchObject({ weightKg: { min: 8, max: 16 }, diaperSize: 4, unitPrice: { label: "la couche" } });
  });

  it("lait : au kilo (prix unitaire d'AZ Labs ou poids du nom), le liquide au litre et à part", () => {
    const offers = parseGrocerySearch(
      {
        products: [
          product({ storeName: "A", name: "Lait croissance liquide 1L", price: 1.5, size: "1l", unitPrice: { value: 0.15, per: "100ml" } }),
          product({ storeName: "B", name: "Lait 1er âge 800g", price: 16, size: null }),
          product({ storeName: "C", name: "Lait 1er âge", price: 21, size: "1,2 kg", unitPrice: { value: 1.75, per: "100g" } }),
        ],
      },
      { unit: "kg" },
    )!;
    expect(offers.map((o) => [o.store, o.unitPrice?.label, o.unitPrice?.eur])).toEqual([
      ["C", "le kg", 17.5],
      ["B", "le kg", 20],
      ["A", "le litre", 1.5],
    ]);
  });

  it("lit la contenance d'un paquet", () => {
    expect(packCount("Couches Pampers Taille 4 9-14kg x38")).toBe(38);
    expect(packCount("Le paquet de 23 couches")).toBe(23);
    expect(packCount("Lingettes bébé 3 x 64")).toBe(192);
    expect(packCount("Lingettes x 64 lingettes")).toBe(64);
    expect(packCount("Sérum physiologique 40x5ml")).toBe(40);
    expect(packCount("Sérum physiologique 30 unidoses de 5 ml")).toBe(30);
    expect(packCount("Pampers Maxi 4")).toBeNull();
    expect(packCount(null)).toBeNull();
    expect(packKg("Lait 2x800g")).toBeCloseTo(1.6);
    expect(packKg("1,2 kg")).toBeCloseTo(1.2);
    expect(packKg("Lait 6x25cl")).toBeNull();
  });

  it("taille et plage de poids des couches", () => {
    expect(diaperWeightRange("Couches Taille 2 3-6Kg")).toEqual({ min: 3, max: 6 });
    expect(diaperWeightRange("couches 4 à 9 kg")).toEqual({ min: 4, max: 9 });
    expect(diaperWeightRange("Pampers taille 6 +15kg")).toEqual({ min: 15, max: 40 });
    expect(diaperWeightRange("Couches Biolane")).toBeNull();
    expect(diaperSizeOf("Couches Bébé Taille 5")).toBe(5);
    expect(diaperSizeOf("Pampers T3")).toBe(3);
    expect([3, 5, 7, 10, 13, 16].map(diaperSizeForWeight)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(diaperFits({ weightKg: { min: 9, max: 14 }, diaperSize: 4 }, 7)).toBe(false);
    expect(diaperFits({ weightKg: { min: 4, max: 9 }, diaperSize: 3 }, 7)).toBe(true);
    expect(diaperFits({ weightKg: null, diaperSize: 3 }, 7)).toBe(true);
    expect(diaperFits({ weightKg: null, diaperSize: null }, 7)).toBe(false);
  });

  it("taille cherchée : pesée récente, sinon poids médian à l'âge", () => {
    const todayKey = "2026-12-16";
    expect(diaperTarget({ weight: { kg: 6.2, day: "2026-12-01" }, ageDays: 120, sex: "female", todayKey })).toEqual({
      size: 2,
      kg: 6.2,
      source: "measured",
      day: "2026-12-01",
    });
    const estimated = diaperTarget({ weight: { kg: 3.4, day: "2026-08-01" }, ageDays: 137, sex: null, todayKey });
    expect(estimated).toMatchObject({ source: "estimated", size: 3 });
    expect(estimated!.kg).toBeGreaterThan(6);
    expect(diaperTarget({ weight: null, ageDays: 9999, sex: null, todayKey })).toBeNull();
  });

  it("logos des enseignes : noms reconnus, fichiers présents et sans script", () => {
    expect(["E.Leclerc", "Intermarché Super", "Carrefour Market", "Hyper U", "Auchan", "Cora", "Inconnu"].map(storeSlug)).toEqual([
      "leclerc",
      "intermarche",
      "carrefour",
      "super-u",
      "auchan",
      "cora",
      null,
    ]);
    expect(storeLogo("E.Leclerc")).toBe("/enseignes/leclerc.svg");
    expect(storeLogo("Carrefour Market")).toBe("/enseignes/carrefour.svg");
    expect(storeLogo("Super U")).toBe("/enseignes/super-u.svg");
    expect(["Leader Price", "Grand Frais", "Supermarchés Match", "Picard", "Naturalia", "SPAR"].map(storeSlug)).toEqual([
      "leader-price",
      "grand-frais",
      "match",
      "picard",
      "naturalia",
      "spar",
    ]);
    expect(storeLogo("Biocoop")).toBeNull();
    for (const file of Object.values(STORE_LOGOS)) {
      if (file!.endsWith(".png")) {
        expect(readFileSync(path.join(process.cwd(), "public", file!)).subarray(1, 4).toString(), file).toBe("PNG");
        continue;
      }
      const svg = readFileSync(path.join(process.cwd(), "public", file!), "utf8");
      expect(svg, file).toContain("<svg");
      expect(svg, file).not.toMatch(/<script|\son[a-z]+\s*=|foreignObject|<!ENTITY|href\s*=\s*["'](https?:|\/\/|javascript:)/i);
    }
  });
});

describe("plusieurs marques : une recherche par marque, offres fusionnées", () => {
  const search = (products: { storeName: string; name: string; price: number; stockState?: string }[]) =>
    parseGrocerySearch({ currency: "EUR", products: products.map((p) => ({ inStock: true, promotions: [], ...p })) }, { unit: "couche" })!;

  it("sans doublon, du moins cher au plus cher à la couche, ruptures en dernier", () => {
    const pampers = search([
      { storeName: "E.Leclerc", name: "Couches Pampers Baby Dry Taille 2 x58", price: 15.9 },
      { storeName: "Auchan", name: "Couches Pampers Premium T2 x30", price: 12.5, stockState: "out_of_stock" },
    ]);
    const lotus = search([
      { storeName: "Carrefour", name: "Couches Lotus Baby Taille 2 x40", price: 9.2 },
      { storeName: "E.Leclerc", name: "Couches Pampers Baby Dry Taille 2 x58", price: 15.9 },
    ]);
    const merged = mergeOffers([pampers, lotus]);
    expect(merged.map((o) => `${o.store} ${o.priceEur}`)).toEqual(["Carrefour 9.2", "E.Leclerc 15.9", "Auchan 12.5"]);
  });
});
