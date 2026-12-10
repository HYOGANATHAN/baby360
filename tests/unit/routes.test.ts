import { describe, expect, it } from "vitest";
import { HOME_ROUTE, isGuestOnlyRoute, isPublicRoute, safeRedirectPath } from "@/lib/auth/routes";

describe("safeRedirectPath", () => {
  it("accepte un chemin interne", () => {
    expect(safeRedirectPath("/suivi?bebe=1")).toBe("/suivi?bebe=1");
  });

  it.each([
    ["//exemple.com", "URL sans schéma"],
    ["https://exemple.com", "URL absolue"],
    ["/\\exemple.com", "barre oblique inverse"],
    ["suivi", "chemin relatif"],
    ["/suivi\n", "caractère de contrôle"],
  ])("refuse %s (%s) et renvoie l'accueil", (value) => {
    expect(safeRedirectPath(value)).toBe(HOME_ROUTE);
  });

  it("renvoie la valeur par défaut si la valeur n'est pas une chaîne", () => {
    expect(safeRedirectPath(undefined)).toBe(HOME_ROUTE);
    expect(safeRedirectPath(["/a"], "/connexion")).toBe("/connexion");
  });
});

describe("routes publiques", () => {
  it("les pages d'authentification sont publiques", () => {
    expect(isPublicRoute("/connexion")).toBe(true);
    expect(isPublicRoute("/auth/confirm")).toBe(true);
  });

  it("les pages de l'application sont privées par défaut", () => {
    expect(isPublicRoute("/tableau-de-bord")).toBe(false);
    expect(isPublicRoute("/admin")).toBe(false);
    expect(isPublicRoute("/connexion-piege")).toBe(false);
    expect(isPublicRoute("/")).toBe(false);
  });

  it("la réinitialisation du mot de passe n'est pas réservée aux visiteurs", () => {
    expect(isGuestOnlyRoute("/mot-de-passe-oublie")).toBe(true);
    expect(isGuestOnlyRoute("/reinitialiser-mot-de-passe")).toBe(false);
  });
});
