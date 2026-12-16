import { describe, expect, it } from "vitest";
import { COMPARE_ITEMS, compareQuery, isCompareItem, MAX_BRANDS, knownBrands, milkTypeForAge, offerHasBrand } from "@/lib/catalog/compare-items";

describe("comparateur : produits, marques, recherche", () => {
  it("construit la recherche avec la marque, la taille de couches et la formule de lait", () => {
    expect(compareQuery("couches", { brand: knownBrands("couches", ["Pampers"])[0], size: 2 })).toBe("couches bébé pampers taille 2");
    expect(compareQuery("couches", { size: null })).toBe("couches bébé");
    expect(compareQuery("lait", { milk: "2", brand: knownBrands("lait", ["Guigoz"])[0] })).toBe("lait 2ème âge guigoz");
    expect(compareQuery("lait", {})).toBe("lait 1er âge");
    expect(compareQuery("lingettes", { size: 3 })).toBe("lingettes bébé");
  });

  it("n'accepte que les marques de la liste du produit, 3 au plus, dans l'ordre de la liste", () => {
    expect(knownBrands("couches", ["Pampers"])[0]?.label).toBe("Pampers");
    expect(knownBrands("couches", ["Guigoz"])).toEqual([]);
    expect(knownBrands("lait", null)).toEqual([]);
    expect(knownBrands("couches", ["Lotus Baby", "Pampers", "Inconnue"]).map((b) => b.label)).toEqual(["Pampers", "Lotus Baby"]);
    expect(knownBrands("couches", ["Pampers", "Huggies", "Lotus Baby", "Biolane"])).toHaveLength(MAX_BRANDS);
    expect(isCompareItem("biberons")).toBe(true);
    expect(isCompareItem("poussette")).toBe(false);
    for (const item of COMPARE_ITEMS) {
      expect(new Set(item.brands.map((b) => b.label)).size, item.id).toBe(item.brands.length);
      for (const b of item.brands) expect(b.label.length, b.label).toBeLessThanOrEqual(40);
    }
  });

  it("reconnaît la marque dans le nom des offres", () => {
    expect(offerHasBrand("Couches LOVE & GREEN taille 2 x40", knownBrands("couches", ["Love & Green"])[0])).toBe(true);
    expect(offerHasBrand("Biberon Philips AVENT Natural 260 ml", knownBrands("biberons", ["Philips Avent"])[0])).toBe(true);
    expect(offerHasBrand("Lait Blédilait 1er âge 900g", knownBrands("lait", ["Blédilait"])[0])).toBe(true);
    expect(offerHasBrand("Couches Mots d'enfants T2", knownBrands("couches", ["Mots d'enfants"])[0])).toBe(true);
    expect(offerHasBrand("Couches Huggies T2", knownBrands("couches", ["Pampers"])[0])).toBe(false);
  });

  it("formule de lait conseillée selon l'âge", () => {
    expect([30, 182, 183, 364, 365].map(milkTypeForAge)).toEqual(["1", "1", "2", "2", "croissance"]);
  });
});
