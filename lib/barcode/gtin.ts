/**
 * Codes-barres des produits (EAN-13, EAN-8, UPC-A, GTIN-14) : fonctions pures, testées.
 */

/** Chiffres du code tapé ou lu (espaces et tirets retirés) ; null si ce n'est pas un code produit. */
export function normalizeBarcode(input: string): string | null {
  const digits = input.replace(/[\s-]/g, "");
  if (!/^\d+$/.test(digits) || ![8, 12, 13, 14].includes(digits.length)) return null;
  return isValidGtin(digits) ? digits : null;
}

/** Clé de contrôle GS1 (dernier chiffre). */
export function isValidGtin(code: string): boolean {
  if (!/^\d{8,14}$/.test(code)) return false;
  const digits = [...code].map(Number);
  const check = digits.pop()!;
  // Poids 3 puis 1 en partant de la droite (hors clé)
  const sum = digits.reverse().reduce((s, d, i) => s + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/** Clé de contrôle à ajouter à 7, 11, 12 ou 13 chiffres (tests, saisie). */
export function gtinCheckDigit(body: string): number {
  const sum = [...body].reverse().reduce((s, d, i) => s + Number(d) * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10;
}

/** « 3 017620 422003 » : forme lisible d'un EAN-13. */
export function formatBarcode(code: string): string {
  return code.length === 13 ? `${code[0]} ${code.slice(1, 7)} ${code.slice(7)}` : code;
}
