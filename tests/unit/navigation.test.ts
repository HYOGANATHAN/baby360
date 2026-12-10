import { describe, expect, it } from "vitest";
import { MOBILE_SECTIONS, NAV_ITEMS, findMobileSection, findNavItem } from "@/lib/navigation";

describe("navigation", () => {
  it("propose 11 entrées sur ordinateur et 5 sur mobile", () => {
    expect(NAV_ITEMS).toHaveLength(11);
    expect(MOBILE_SECTIONS).toHaveLength(5);
  });

  it("rattache chaque écran à un espace de la barre mobile", () => {
    for (const item of NAV_ITEMS) {
      expect(findMobileSection(item.href), item.href).toBeDefined();
    }
  });

  it("reconnaît les sous-pages", () => {
    expect(findNavItem("/suivi/historique")?.href).toBe("/suivi");
    expect(findMobileSection("/budget")?.label).toBe("Achats");
    expect(findNavItem("/suivi-piege")).toBeUndefined();
  });
});
