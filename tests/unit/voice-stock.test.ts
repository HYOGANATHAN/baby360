import { describe, expect, it } from "vitest";
import { parseStockVoice, splitProducts } from "@/lib/voice/stock";

const stocks = [
  { inventory_id: "a", name: "Couches Pampers", category: "diapers", unit: "couches", size_label: "T3" },
  { inventory_id: "b", name: "Lingettes à l'eau", category: "wipes", unit: "lingettes", size_label: null },
  { inventory_id: "c", name: "Lait Guigoz 2e âge", category: "formula", unit: "boîtes", size_label: null },
  { inventory_id: "d", name: "Couches nuit", category: "diapers", unit: "couches", size_label: "T4" },
];
const now = new Date("2026-12-12T10:00:00+01:00");
const parse = (text: string) => {
  const r = parseStockVoice(text, now, stocks);
  if (!r.ok) throw new Error(r.message);
  return r.drafts;
};

describe("saisie vocale des stocks", () => {
  it("achat : paquets × unités, montant, enseigne, stock selon la taille", () => {
    expect(parse("J'ai acheté 2 paquets de 50 couches taille 3 pour 32 euros chez Carrefour")).toEqual([
      expect.objectContaining({ action: "purchase", inventoryId: "a", quantity: 100, amount_eur: 32, retailer_name: "Carrefour", spent_on: "2026-12-12" }),
    ]);
    expect(parse("j'ai acheté 3 boîtes de lait guigoz pour 45 euros 90 hier")).toEqual([
      expect.objectContaining({ action: "purchase", inventoryId: "c", quantity: 3, amount_eur: 45.9, spent_on: "2026-12-11" }),
    ]);
  });

  it("recomptage, y compris une quantité de paquets à préciser", () => {
    const [couches, lingettes] = parse("il reste 40 couches T4 et 2 paquets de lingettes");
    expect(couches).toEqual(expect.objectContaining({ action: "recount", inventoryId: "d", counted: 40 }));
    expect(lingettes).toEqual(expect.objectContaining({ action: "recount", inventoryId: "b", counted: null }));
    expect(lingettes.summary).toContain("2 paquets");
  });

  it("plusieurs achats dans une phrase", () => {
    expect(parse("acheté 72 lingettes et 2 boîtes de lait").map((d) => d.action === "purchase" && [d.inventoryId, d.quantity])).toEqual([
      ["b", 72],
      ["c", 2],
    ]);
  });

  it("liste de courses : articles connus ou libres, quantité à part", () => {
    expect(parse("Ajoute des lingettes et du coton à la liste de courses").map((d) => d.action === "shopping" && d.label)).toEqual([
      "Lingettes à l'eau",
      "Coton",
    ]);
    expect(parse("il faut racheter 2 paquets de couches taille 4")).toEqual([
      expect.objectContaining({ action: "shopping", label: "Couches nuit (T4)", quantity: "2 paquets" }),
    ]);
  });

  it("achat et liste de courses dans la même phrase", () => {
    expect(parse("j'ai acheté 3 boîtes de lait et ajoute du coton à la liste").map((d) => d.action)).toEqual(["purchase", "shopping"]);
  });

  it("stock ambigu ou inconnu : à choisir", () => {
    expect(parse("il reste 20 couches")[0]).toEqual(expect.objectContaining({ inventoryId: null, counted: 20 }));
    // Un seul stock (des couches) : des lingettes ne lui sont pas attribuées
    const one = parseStockVoice("il reste 1 paquet de lingettes", now, [stocks[0]]);
    expect(one.ok && one.drafts[0]).toEqual(expect.objectContaining({ action: "recount", inventoryId: null }));
    const only = parseStockVoice("il reste 12", now, [stocks[0]]);
    expect(only.ok && only.drafts[0]).toEqual(expect.objectContaining({ inventoryId: "a", counted: 12 }));
  });

  it("phrase sans intention reconnue", () => {
    expect(parseStockVoice("bonjour", now, stocks).ok).toBe(false);
    expect(parseStockVoice("  ", now, stocks).ok).toBe(false);
  });

  it("découpage : un morceau par produit", () => {
    expect(splitProducts("acheté des couches pour 20 euros et 2 boîtes de lait", stocks)).toEqual(["acheté des couches pour 20 euros", "2 boîtes de lait"]);
    expect(splitProducts("acheté du lait guigoz et ensuite rien", stocks)).toEqual(["acheté du lait guigoz et rien"]);
  });
});
