/** Budget mensuel — fonctions pures, testées. Mois au format AAAA-MM (heure de Paris). */

export const EXPENSE_CATEGORIES = {
  diapers: "Couches",
  food: "Alimentation",
  health: "Santé",
  hygiene: "Hygiène",
  equipment: "Équipement",
  clothing: "Vêtements",
  childcare: "Garde",
  toys: "Jouets",
  other: "Autre",
} as const;
export type ExpenseCategory = keyof typeof EXPENSE_CATEGORIES;
export const isExpenseCategory = (v: unknown): v is ExpenseCategory => typeof v === "string" && v in EXPENSE_CATEGORIES;

export const isMonthKey = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) && v >= "2000-01" && v <= "2100-12";

export const monthOf = (dayKey: string) => dayKey.slice(0, 7);
export const monthStart = (month: string) => `${month}-01`;

export function addMonths(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Premier jour du mois suivant (borne exclue des requêtes). */
export const monthEndExclusive = (month: string) => monthStart(addMonths(month, 1));

/** « décembre 2026 » */
export function formatMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 15)));
}

type ExpenseLike = { amount_eur: number; saving_eur: number; category: string };

export type BudgetSummary = {
  spent: number;
  saving: number;
  budget: number | null;
  remaining: number | null;
  /** Part du budget consommée, en % (peut dépasser 100). */
  pct: number | null;
  status: "none" | "ok" | "warn" | "over";
};

const cents = (n: number) => Math.round(n * 100) / 100;

export function summarizeBudget(budget: number | null, expenses: ExpenseLike[]): BudgetSummary {
  const spent = cents(expenses.reduce((s, e) => s + e.amount_eur, 0));
  const saving = cents(expenses.reduce((s, e) => s + e.saving_eur, 0));
  if (budget === null) return { spent, saving, budget: null, remaining: null, pct: null, status: "none" };
  const pct = Math.round((spent / budget) * 100);
  return {
    spent,
    saving,
    budget,
    remaining: cents(budget - spent),
    pct,
    status: spent > budget ? "over" : pct >= 80 ? "warn" : "ok",
  };
}

/** Dépenses par catégorie, de la plus élevée à la plus faible. */
export function byCategory(expenses: ExpenseLike[]): { category: string; label: string; amount: number }[] {
  const totals = new Map<string, number>();
  for (const e of expenses) totals.set(e.category, (totals.get(e.category) ?? 0) + e.amount_eur);
  return [...totals.entries()]
    .map(([category, amount]) => ({
      category,
      label: EXPENSE_CATEGORIES[category as ExpenseCategory] ?? category,
      amount: cents(amount),
    }))
    .sort((a, b) => b.amount - a.amount || a.label.localeCompare(b.label, "fr"));
}
