import { describe, expect, it } from "vitest";
import {
  CARE_FILTERS,
  careHref,
  distanceKm,
  communePostalLabel,
  communeQuery,
  communeShortName,
  formatDistance,
  normalizeSearch,
  parseCoordinate,
  parseFilter,
  parseRadius,
  telHref,
} from "@/lib/care/search";

describe("annuaire de soins : paramètres d'URL", () => {
  it("n'accepte que les rayons 5, 10, 15, 20 et 30 km", () => {
    expect([5, 10, 15, 20, 30].map((r) => parseRadius(String(r)))).toEqual([5, 10, 15, 20, 30]);
    expect(parseRadius("7")).toBe(10);
    expect(parseRadius("100")).toBe(10);
    expect(parseRadius(undefined)).toBe(10);
  });

  it("revient au filtre « Tout » pour une valeur inconnue", () => {
    expect(parseFilter("pmi")).toBe("pmi");
    expect(parseFilter("toString")).toBe("tout");
    expect(parseFilter(["pmi"])).toBe("tout");
  });

  it("les urgences regroupent les urgences pédiatriques et générales", () => {
    expect(CARE_FILTERS.urgences.kinds).toEqual(["pediatric_emergency", "emergency"]);
    expect(CARE_FILTERS.tout.kinds).toHaveLength(4);
  });

  it("arrondit la position à 0,01° et refuse les valeurs invalides", () => {
    expect(parseCoordinate("47.218371", 90)).toBe(47.22);
    expect(parseCoordinate("-1.5536", 180)).toBe(-1.55);
    expect(parseCoordinate("91", 90)).toBeNull();
    expect(parseCoordinate("1e3", 180)).toBeNull();
    expect(parseCoordinate(undefined, 90)).toBeNull();
  });
});

describe("annuaire de soins : recherche de commune", () => {
  it("normalise comme l'import (accents, tirets, saint)", () => {
    expect(normalizeSearch("Saint-Étienne")).toBe("saint etienne");
    expect(normalizeSearch("St Ouen")).toBe("saint ouen");
    expect(normalizeSearch("  L'Haÿ-les-Roses ")).toBe("l hay les roses");
  });

  it("garde un code postal tel quel", () => {
    expect(communeQuery(" 69003 ")).toBe("69003");
    expect(communeQuery("Lyon 3")).toBe("lyon 3");
  });
});

describe("annuaire de soins : liens et mise en forme", () => {
  it("construit des adresses courtes et sans valeur par défaut", () => {
    expect(careHref({ filtre: "tout", rayon: 10 })).toBe("/sante/trouver");
    expect(careHref({ filtre: "pmi", rayon: 5, commune: "75115" })).toBe("/sante/trouver?filtre=pmi&rayon=5&commune=75115");
    expect(careHref({ rayon: 30, lat: 47.2184, lon: -1.5536 })).toBe("/sante/trouver?rayon=30&lat=47.22&lon=-1.55");
    expect(careHref({ q: "Nantes" })).toBe("/sante/trouver?q=Nantes");
  });

  it("ajoute « favoris=1 » en tête de l'adresse", () => {
    expect(careHref({ favoris: true, commune: "75115" })).toBe("/sante/trouver?favoris=1&commune=75115");
  });

  it("calcule la distance comme la base (haversine)", () => {
    expect(distanceKm({ lat: 45, lon: 5 }, { lat: 45.02, lon: 5 })).toBe(2.2);
    expect(distanceKm({ lat: 45, lon: 5 }, { lat: 45, lon: 5.1 })).toBe(7.9);
    expect(distanceKm({ lat: 48.8566, lon: 2.3522 }, { lat: 45.764, lon: 4.8357 })).toBeCloseTo(392, -1);
  });

  it("affiche la distance en français", () => {
    expect(formatDistance(0.4)).toBe("à moins d'1 km");
    expect(formatDistance(4.25)).toBe("à 4,3 km");
    expect(formatDistance(12)).toBe("à 12 km");
  });

  it("compose un lien d'appel sans espaces", () => {
    expect(telHref("04 76 76 50 26")).toBe("tel:0476765026");
  });
});

describe("annuaire de soins : liste de communes", () => {
  it("raccourcit les arrondissements", () => {
    expect(communeShortName("Lyon 3e Arrondissement")).toBe("Lyon 3e");
    expect(communeShortName("Paris")).toBe("Paris");
  });

  it("affiche le code postal tapé, le seul, ou la plage", () => {
    const marseille = { postal_codes: ["13016", "13001", "13008"] };
    expect(communePostalLabel(marseille, "1300")).toBe("13001");
    expect(communePostalLabel(marseille, "marseille")).toBe("13001 à 13016");
    expect(communePostalLabel({ postal_codes: ["44000"] })).toBe("44000");
    expect(communePostalLabel({ postal_codes: [] })).toBe("");
  });
});
