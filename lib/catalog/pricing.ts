/** Libellés et formats du catalogue (administration, promotions, budget). */

export const AVAILABILITY_LABEL: Record<string, string> = {
  in_stock: "En stock",
  limited: "Stock limité",
  out_of_stock: "Rupture",
  unknown: "Disponibilité inconnue",
};

export const DIAPER_SIZES = ["T0", "T1", "T2", "T3", "T4", "T5", "T6", "T7"] as const;

/** « 12,90 € » */
export const formatEuro = (n: number) =>
  n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
