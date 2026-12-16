import { describe, expect, it } from "vitest";
import { COMPARE_ITEMS, compareQuery, isCompareItem, knownBrand, milkTypeForAge, offerHasBrand } from "@/lib/catalog/compare-items";

describe("comparateur : produits, marques, recherche", () => {
  it("construit la recherche avec la marque, la taille de couches et la formule de lait", () => {
    expect(compareQuery("couches", { brand: knownBrand("couches", "Pampers"), size: 2 })).toBe("couches bébé pampers taille 2");
    expect(compareQuery("couches", { size: null })).toBe("couches bébé");
    expect(compareQuery("lait", { milk: "2", brand: knownBrand("lait", "Guigoz") })).toBe("lait 2ème âge guigoz");
    expect(compareQuery("lait", {})).toBe("lait 1er âge");
    expect(compareQuery("lingettes", { size: 3 })).toBe("lingettes bébé");
  });

  it("n'accepte que les marques de la liste du produit", () => {
    expect(knownBrand("couches", "Pampers")?.label).toBe("Pampers");
    expect(knownBrand("couches", "Guigoz")).toBeNull();
    expect(knownBrand("lait", null)).toBeNull();
    expect(isCompareItem("biberons")).toBe(true);
    expect(isCompareItem("poussette")).toBe(false);
    for (const item of COMPARE_ITEMS) {
      expect(new Set(item.brands.map((b) => b.label)).size, item.id).toBe(item.brands.length);
      for (const b of item.brands) expect(b.label.length, b.label).toBeLessThanOrEqual(40);
    }
  });

  it("reconnaît la marque dans le nom des offres", () => {
    expect(offerHasBrand("Couches LOVE & GREEN taille 2 x40", knownBrand("couches", "Love & Green")!)).toBe(true);
    expect(offerHasBrand("Biberon Philips AVENT Natural 260 ml", knownBrand("biberons", "Philips Avent")!)).toBe(true);
    expect(offerHasBrand("Lait Blédilait 1er âge 900g", knownBrand("lait", "Blédilait")!)).toBe(true);
    expect(offerHasBrand("Couches Mots d'enfants T2", knownBrand("couches", "Mots d'enfants")!)).toBe(true);
    expect(offerHasBrand("Couches Huggies T2", knownBrand("couches", "Pampers")!)).toBe(false);
  });

  it("formule de lait conseillée selon l'âge", () => {
    expect([30, 182, 183, 364, 365].map(milkTypeForAge)).toEqual(["1", "1", "2", "2", "croissance"]);
  });
});
