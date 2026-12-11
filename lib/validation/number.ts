/** Accepte la virgule décimale française (« 3,42 ») en plus du point. */
export function normalizeDecimal(value: unknown): unknown {
  return typeof value === "string" ? value.trim().replace(/\s/g, "").replace(",", ".") : value;
}
