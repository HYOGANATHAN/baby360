import { describe, expect, it } from "vitest";
import {
  bestOffer,
  deliveredUnitPrice,
  formatEuro,
  formatUnitEuro,
  formatWeightRange,
  sortProducts,
  suggestSizes,
  unitPrice,
} from "@/lib/catalog/pricing";
import { daysLeft, expiryLabel, formatDiscount, isCurrent, sortPromotions } from "@/lib/catalog/promotions";
import { offerSchema, parseAttributes, productSchema, promotionSchema } from "@/lib/validation/catalog";

const offer = (price: number, promo: number | null, shipping: number | null, availability = "in_stock") => ({
  price_eur: price,
  promo_price_eur: promo,
  shipping_eur: shipping,
  availability,
});

describe("prix du comparateur", () => {
  it("prix par couche : promotion prioritaire, comme la vue offer_prices", () => {
    expect(unitPrice(offer(15.6, 13, 2.6), 52)).toBe(0.25);
    expect(deliveredUnitPrice(offer(15.6, 13, 2.6), 52)).toBe(0.3);
  });

  it("livraison inconnue : pas de prix livré (jamais supposée gratuite)", () => {
    expect(deliveredUnitPrice(offer(10, null, null), 40)).toBeNull();
    expect(unitPrice(offer(10, null, null), null)).toBeNull();
  });

  it("meilleure offre : écarte les ruptures, livraison inconnue en dernier", () => {
    const a = offer(12, null, 5); // 0,30 · livré 0,425
    const b = offer(14, null, 0); // 0,35 · livré 0,35
    const c = offer(9, null, 0, "out_of_stock");
    const d = offer(11, null, null); // 0,275 · livré inconnu
    expect(bestOffer([a, b, c, d], 40, "unit")).toBe(d);
    expect(bestOffer([a, b, c, d], 40, "delivered")).toBe(b);
    expect(bestOffer([c], 40, "unit")).toBeNull();
  });

  it("trie les produits par prix de leur meilleure offre", () => {
    const p1 = { name: "cher", units_per_pack: 20, offers: [offer(10, null, 0)] }; // 0,50
    const p2 = { name: "éco", units_per_pack: 60, offers: [offer(15, null, 0)] }; // 0,25
    const p3 = { name: "sans offre", units_per_pack: 30, offers: [] };
    expect(sortProducts([p3, p1, p2], "unit").map((p) => p.name)).toEqual(["éco", "cher", "sans offre"]);
  });

  it("taille conseillée selon le poids et les plages du catalogue", () => {
    const products = [
      { size_label: "T2", weight_min_kg: 3, weight_max_kg: 6 },
      { size_label: "T3", weight_min_kg: 5, weight_max_kg: 9 },
      { size_label: "T4", weight_min_kg: 8, weight_max_kg: 14 },
      { size_label: null, weight_min_kg: null, weight_max_kg: null },
    ];
    expect(suggestSizes(5.85, products)).toEqual(["T2", "T3"]);
    expect(suggestSizes(12, products)).toEqual(["T4"]);
    expect(suggestSizes(null, products)).toEqual([]);
  });

  it("formats français", () => {
    expect(formatEuro(12.9).replace(/\s/g, " ")).toBe("12,90 €");
    expect(formatUnitEuro(0.2483).replace(/\s/g, " ")).toBe("0,248 €");
    expect(formatUnitEuro(0.25).replace(/\s/g, " ")).toBe("0,25 €");
    expect(formatWeightRange(3, 6)).toBe("3 à 6 kg");
    expect(formatWeightRange(11, null)).toBe("dès 11 kg");
  });
});

describe("promotions", () => {
  const today = "2026-12-11";
  it("période et jours restants", () => {
    expect(isCurrent({ starts_on: "2026-12-01", ends_on: "2026-12-11" }, today)).toBe(true);
    expect(isCurrent({ starts_on: "2026-12-12", ends_on: "2026-12-20" }, today)).toBe(false);
    expect(daysLeft("2026-12-11", today)).toBe(0);
    expect(daysLeft("2027-01-02", today)).toBe(22);
  });

  it("libellés d'expiration", () => {
    expect(expiryLabel("2026-12-11", today)).toBe("Dernier jour");
    expect(expiryLabel("2026-12-12", today)).toBe("Se termine demain");
    expect(expiryLabel("2026-12-14", today)).toBe("Plus que 3 jours");
    expect(expiryLabel("2026-12-31", today)).toMatch(/^Jusqu'au 31 décembre 2026$/);
    expect(formatDiscount(25)).toBe("−25 %");
  });

  it("tris : fin la plus proche, plus forte réduction", () => {
    const list = [
      { title: "A", starts_on: today, ends_on: "2026-12-20", discount_pct: 10 },
      { title: "B", starts_on: today, ends_on: "2026-12-12", discount_pct: 5 },
      { title: "C", starts_on: today, ends_on: "2026-12-30", discount_pct: 40 },
    ];
    expect(sortPromotions(list, "fin").map((p) => p.title)).toEqual(["B", "A", "C"]);
    expect(sortPromotions(list, "reduction").map((p) => p.title)).toEqual(["C", "A", "B"]);
  });
});

describe("formulaires d'administration", () => {
  const ids = { category_id: crypto.randomUUID(), brand_id: crypto.randomUUID() };

  it("couches : taille et conditionnement obligatoires, poids cohérents", () => {
    const r = productSchema(true).safeParse({ ...ids, name: "Couches test", weight_min_kg: "9", weight_max_kg: "5" });
    expect(r.success).toBe(false);
    const paths = r.error!.issues.map((i) => i.path[0]);
    expect(paths).toEqual(expect.arrayContaining(["size_label", "units_per_pack", "weight_max_kg"]));
    const ok = productSchema(true).safeParse({ ...ids, name: "Couches test", size_label: "T3", units_per_pack: "52", weight_min_kg: "5,5" });
    expect(ok.success && ok.data.weight_min_kg).toBe(5.5);
  });

  it("équipement : aucune taille exigée ; adresse web en https seulement", () => {
    expect(productSchema(false).safeParse({ ...ids, name: "Poussette" }).success).toBe(true);
    expect(productSchema(false).safeParse({ ...ids, name: "P", image_url: "http://exemple.test/a.png" }).success).toBe(false);
  });

  it("caractéristiques « Clé : valeur »", () => {
    expect(parseAttributes("Norme : R129 (i-Size)\n\nPoids : 4,2 kg")).toEqual({
      success: true,
      attributes: [
        { key: "Norme", value: "R129 (i-Size)", sort_order: 0 },
        { key: "Poids", value: "4,2 kg", sort_order: 1 },
      ],
    });
    expect(parseAttributes("Norme R129").success).toBe(false);
    expect(parseAttributes("Poids : 4 kg\npoids : 5 kg").success).toBe(false);
  });

  it("offre : prix promotionnel inférieur au prix, virgule acceptée", () => {
    const base = { product_id: crypto.randomUUID(), retailer_id: crypto.randomUUID(), availability: "in_stock" };
    const ok = offerSchema.safeParse({ ...base, price_eur: "15,60", promo_price_eur: "13", shipping_eur: "" });
    expect(ok.success && [ok.data.price_eur, ok.data.promo_price_eur, ok.data.shipping_eur]).toEqual([15.6, 13, null]);
    expect(offerSchema.safeParse({ ...base, price_eur: "10", promo_price_eur: "12" }).success).toBe(false);
  });

  it("promotion : période et prix cohérents", () => {
    const base = { retailer_id: crypto.randomUUID(), title: "Promo", category: "diapers", original_price_eur: "20" };
    expect(promotionSchema.safeParse({ ...base, promo_price_eur: "15", starts_on: "2026-12-01", ends_on: "2026-12-10" }).success).toBe(true);
    expect(promotionSchema.safeParse({ ...base, promo_price_eur: "25", starts_on: "2026-12-01", ends_on: "2026-12-10" }).success).toBe(false);
    expect(promotionSchema.safeParse({ ...base, promo_price_eur: "15", starts_on: "2026-12-10", ends_on: "2026-12-01" }).success).toBe(false);
  });
});
