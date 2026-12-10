import { describe, expect, it } from "vitest";
import { newPasswordSchema, signInSchema, signUpSchema, toFieldErrors } from "@/lib/validation/auth";

const validSignUp = {
  displayName: " Camille ",
  email: " Camille@Exemple.TEST ",
  password: "bebe2026",
  demoAccepted: "on",
};

describe("inscription", () => {
  it("normalise le prénom et l'adresse e-mail", () => {
    const result = signUpSchema.parse(validSignUp);
    expect(result.displayName).toBe("Camille");
    expect(result.email).toBe("camille@exemple.test");
  });

  it.each([
    ["court1", "8 caractères minimum."],
    ["motdepasse", "Le mot de passe doit contenir au moins un chiffre."],
    ["12345678", "Le mot de passe doit contenir au moins une lettre."],
  ])("refuse le mot de passe %s", (password, message) => {
    const result = signUpSchema.safeParse({ ...validSignUp, password });
    expect(result.success).toBe(false);
    expect(toFieldErrors(result.error!)?.password).toContain(message);
  });

  it("exige la confirmation « données fictives »", () => {
    const result = signUpSchema.safeParse({ ...validSignUp, demoAccepted: undefined });
    expect(result.success).toBe(false);
    expect(toFieldErrors(result.error!)?.demoAccepted).toBeDefined();
  });

  it("refuse une adresse e-mail invalide avec un message en français", () => {
    const result = signInSchema.safeParse({ email: "pas-une-adresse", password: "x" });
    expect(toFieldErrors(result.error!)?.email).toEqual(["Adresse e-mail invalide."]);
  });
});

describe("nouveau mot de passe", () => {
  it("exige deux saisies identiques", () => {
    const result = newPasswordSchema.safeParse({ password: "bebe2026", confirm: "bebe2027" });
    expect(toFieldErrors(result.error!)?.confirm).toEqual(["Les deux mots de passe sont différents."]);
  });

  it("accepte deux saisies identiques", () => {
    expect(newPasswordSchema.safeParse({ password: "bebe2026", confirm: "bebe2026" }).success).toBe(true);
  });
});
