import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { BudgetForm, ExpenseActions, NewExpenseButton } from "@/components/stock/budget-forms";
import { getAppContext, requireArea } from "@/lib/auth/dal";
import { EXPENSE_CATEGORIES, addMonths, byCategory, formatMonth, isMonthKey, monthOf, summarizeBudget, type ExpenseCategory } from "@/lib/budget";
import { formatEuro } from "@/lib/catalog/pricing";
import { getMonthBudget, getMonthExpenses } from "@/lib/household/queries";
import { formatDate, parisDayKey } from "@/lib/time";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Budget" };

const STATUS = {
  none: { text: "Aucun budget défini pour ce mois.", cls: "bg-muted text-muted-foreground", bar: "bg-sage-strong" },
  ok: { text: "Dans le budget.", cls: "bg-ok-soft text-ok", bar: "bg-sage-strong" },
  warn: { text: "Attention : plus de 80 % du budget est dépensé.", cls: "bg-warn-soft text-warn", bar: "bg-warn" },
  over: { text: "Budget dépassé.", cls: "bg-low-soft text-low", bar: "bg-low" },
} as const;

function Tile({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="grid gap-1 rounded-[28px] glass ring-1 ring-white/70 p-4">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="text-xl font-bold tracking-tight tabular-nums">{value}</p>
      {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
    </div>
  );
}

export default async function BudgetPage({ searchParams }: PageProps<"/budget">) {
  await requireArea("budget");
  const [{ household }, params] = await Promise.all([getAppContext(), searchParams]);
  const today = parisDayKey(new Date());
  const currentMonth = monthOf(today);
  const month = isMonthKey(params.mois) && params.mois <= currentMonth ? params.mois : currentMonth;
  const [expenses, budget] = await Promise.all([getMonthExpenses(household.id, month), getMonthBudget(household.id, month)]);
  const sum = summarizeBudget(budget, expenses);
  const categories = byCategory(expenses);
  const max = categories[0]?.amount ?? 0;
  const label = formatMonth(month);
  const status = STATUS[sum.status];

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">Budget</h1>
          <p className="text-sm text-muted-foreground">Dépenses réelles du foyer pour bébé, mois par mois.</p>
        </div>
        <NewExpenseButton today={today} />
      </div>

      <nav aria-label="Mois" className="mb-5 flex items-center gap-2">
        <Link
          href={`/budget?mois=${addMonths(month, -1)}`}
          className="grid size-11 place-items-center rounded-full border bg-white/80 hover:bg-muted"
          aria-label={`Mois précédent : ${formatMonth(addMonths(month, -1))}`}
        >
          <ChevronLeftIcon className="size-5" aria-hidden />
        </Link>
        <h2 className="min-w-40 text-center text-lg font-bold first-letter:uppercase" aria-live="polite">
          {label}
        </h2>
        {month < currentMonth ? (
          <Link
            href={`/budget?mois=${addMonths(month, 1)}`}
            className="grid size-11 place-items-center rounded-full border bg-white/80 hover:bg-muted"
            aria-label={`Mois suivant : ${formatMonth(addMonths(month, 1))}`}
          >
            <ChevronRightIcon className="size-5" aria-hidden />
          </Link>
        ) : (
          <span className="size-11" aria-hidden />
        )}
      </nav>

      <section aria-label={`Résumé de ${label}`} className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Dépensé" value={formatEuro(sum.spent)} detail={`${expenses.length} dépense${expenses.length > 1 ? "s" : ""}`} />
        <Tile label="Budget" value={sum.budget === null ? "—" : formatEuro(sum.budget)} />
        <Tile
          label={sum.remaining !== null && sum.remaining < 0 ? "Dépassement" : "Reste"}
          value={sum.remaining === null ? "—" : formatEuro(Math.abs(sum.remaining))}
        />
        <Tile label="Économies réalisées" value={formatEuro(sum.saving)} detail="Remises réellement obtenues" />
      </section>

      <div className="mb-6 grid gap-3 rounded-[28px] glass ring-1 ring-white/70 p-4">
        {sum.pct !== null && (
          <div
            role="progressbar"
            aria-label="Part du budget dépensée"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.min(100, sum.pct)}
            aria-valuetext={`${sum.pct} % du budget dépensé`}
            className="h-3 overflow-hidden rounded-full bg-muted"
          >
            <div className={cn("h-full rounded-full", status.bar)} style={{ width: `${Math.min(100, sum.pct)}%` }} />
          </div>
        )}
        <p className={cn("w-fit rounded-md px-2 py-0.5 text-sm font-medium", status.cls)}>
          {status.text}
          {sum.pct !== null && ` ${sum.pct} % dépensé.`}
        </p>
        <BudgetForm month={month} amount={budget} monthLabel={label} />
      </div>

      {expenses.length === 0 ? (
        <p className="rounded-[28px] glass ring-1 ring-white/70 p-6 text-sm text-muted-foreground">
          Aucune dépense en {label}. Ajoutez-en une, ou enregistrez un achat avec son montant depuis les{" "}
          <Link href="/stocks" className="font-semibold text-sage-strong hover:underline">
            stocks
          </Link>
          .
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[18rem_1fr] lg:items-start">
          <section aria-labelledby="par-categorie" className="rounded-[28px] glass ring-1 ring-white/70 p-4">
            <h2 id="par-categorie" className="mb-3 font-bold">
              Par catégorie
            </h2>
            <ul className="grid gap-3">
              {categories.map((c) => (
                <li key={c.category} className="grid gap-1">
                  <div className="flex justify-between gap-2 text-sm">
                    <span>{c.label}</span>
                    <span className="font-semibold tabular-nums">{formatEuro(c.amount)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-muted" aria-hidden>
                    <div className="h-full rounded-full bg-sage-strong" style={{ width: `${Math.max(2, (c.amount / max) * 100)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="depenses">
            <h2 id="depenses" className="mb-3 font-bold">
              Dépenses
            </h2>
            <ul aria-label={`Dépenses de ${label}`} className="divide-y rounded-[28px] glass ring-1 ring-white/70">
              {expenses.map((e) => (
                <li key={e.id} className="flex items-start gap-3 py-3 pr-1 pl-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{e.description}</p>
                    <p className="text-xs text-muted-foreground">
                      {[
                        formatDate(e.spent_on),
                        EXPENSE_CATEGORIES[e.category as ExpenseCategory] ?? e.category,
                        e.retailer_name,
                        e.saving_eur > 0 && `économie ${formatEuro(e.saving_eur)}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <p className="pt-0.5 font-semibold whitespace-nowrap tabular-nums">{formatEuro(e.amount_eur)}</p>
                  <ExpenseActions expense={e} today={today} />
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </>
  );
}
