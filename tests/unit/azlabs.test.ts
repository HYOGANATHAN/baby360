import { describe, expect, it } from "vitest";
import { parseGrocerySearch } from "@/lib/catalog/azlabs";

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
  it("garde les offres avec un prix, en stock d'abord puis du moins cher au plus cher", () => {
    const offers = parseGrocerySearch({
      query: "lait 1er âge",
      currency: "EUR",
      stores: ["fr_leclerc", "fr_auchan", "fr_carrefour"],
      errors: {},
      products: [
        product({ storeName: "Carrefour", price: 13.9, oldPrice: 15.2, promotions: ["-10 %"] }),
        product({ storeName: "Auchan", price: 11.2, inStock: false }),
        product({ storeName: "E.Leclerc", price: 12.5 }),
        product({ storeName: "Monoprix", price: null }),
        product({ storeName: "E.Leclerc", price: 12.5 }),
      ],
    });
    expect(offers?.map((o) => [o.store, o.priceEur])).toEqual([
      ["E.Leclerc", 12.5],
      ["Carrefour", 13.9],
      ["Auchan", 11.2],
    ]);
    expect(offers?.[1]).toMatchObject({ oldPriceEur: 15.2, promotion: "-10 %", size: "800 g" });
    expect(offers?.[2].inStock).toBe(false);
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
});
