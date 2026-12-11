import { afterEach, describe, expect, it, vi } from "vitest";
import { randomId } from "@/lib/random-id";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("identifiant aléatoire côté navigateur", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("UUID v4 valide, même sans crypto.randomUUID (page en http hors localhost)", () => {
    const real = globalThis.crypto;
    vi.stubGlobal("crypto", { getRandomValues: real.getRandomValues.bind(real) });
    expect(typeof crypto.randomUUID).toBe("undefined");
    const ids = new Set(Array.from({ length: 50 }, () => randomId()));
    expect(ids.size).toBe(50);
    for (const id of ids) expect(id).toMatch(UUID_V4);
  });

  it("utilise crypto.randomUUID quand il existe", () => {
    expect(randomId()).toMatch(UUID_V4);
  });
});
