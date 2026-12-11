import { z } from "zod";

/** Accepte la virgule décimale française (« 3,42 ») en plus du point. */
export function normalizeDecimal(value: unknown): unknown {
  return typeof value === "string" ? value.trim().replace(/\s/g, "").replace(",", ".") : value;
}

/** Nombre facultatif (champ vide → null), borné, virgule acceptée. */
export const optionalNumber = (min: number, max: number, label: string) =>
  z
    .preprocess(normalizeDecimal, z.union([z.literal(""), z.coerce.number({ error: `${label} : nombre attendu.` })]).optional())
    .transform((v) => (v === "" || v === undefined ? null : v))
    .refine((v) => v === null || (Number.isFinite(v) && v >= min && v <= max), {
      error: `${label} : entre ${String(min).replace(".", ",")} et ${max}.`,
    });
