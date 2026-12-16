"use client";

import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { SelectField, TextareaField } from "@/components/forms/choice-fields";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { errorMessage, useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EXPENSE_CATEGORIES } from "@/lib/budget";
import type { FormState } from "@/lib/validation/form-state";
import { deleteExpense, saveBudget, saveExpense } from "@/app/(app)/budget/actions";

type Expense = {
  id: string;
  spent_on: string;
  description: string;
  category: string;
  quantity: number;
  amount_eur: number;
  retailer_name: string | null;
  saving_eur: number;
  comment: string | null;
};

const CATEGORY_OPTIONS = Object.entries(EXPENSE_CATEGORIES).map(([value, label]) => ({ value, label }));
const num = (n: number | null | undefined) => (n == null || n === 0 ? "" : String(n).replace(".", ","));

function useCloseOnSuccess(state: FormState, onDone?: () => void) {
  useEffect(() => {
    if (state.status === "success") onDone?.();
  }, [state, onDone]);
}

function ExpenseForm({ expense, today, onDone }: { expense?: Expense; today: string; onDone: () => void }) {
  const f = useActionForm(saveExpense);
  useCloseOnSuccess(f.state, onDone);
  const id = (k: string) => `depense-${expense?.id ?? "nouvelle"}-${k}`;
  return (
    <form key={f.key} action={f.formAction} className="grid gap-4" noValidate>
      {expense && <input type="hidden" name="id" value={expense.id} />}
      <FormField id={id("description")} name="description" label="Description" placeholder="Couches T3, 2 paquets" defaultValue={f.pick("description", expense?.description)} errors={f.e.description} required />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id={id("montant")} name="amount_eur" label="Montant (€)" inputMode="decimal" defaultValue={f.pick("amount_eur", num(expense?.amount_eur))} errors={f.e.amount_eur} required />
        <FormField id={id("date")} name="spent_on" type="date" label="Date" max={today} defaultValue={f.pick("spent_on", expense?.spent_on ?? today)} errors={f.e.spent_on} required />
        <SelectField id={id("categorie")} name="category" label="Catégorie" options={CATEGORY_OPTIONS} defaultValue={f.pick("category", expense?.category ?? "diapers")} errors={f.e.category} />
        <FormField id={id("quantite")} name="quantity" label="Quantité" inputMode="numeric" defaultValue={f.pick("quantity", expense?.quantity ?? 1)} errors={f.e.quantity} />
        <FormField id={id("enseigne")} name="retailer_name" label="Enseigne" defaultValue={f.pick("retailer_name", expense?.retailer_name)} errors={f.e.retailer_name} />
        <FormField
          id={id("economie")}
          name="saving_eur"
          label="Économie réalisée (€)"
          inputMode="decimal"
          hint="Remise réellement obtenue."
          defaultValue={f.pick("saving_eur", num(expense?.saving_eur))}
          errors={f.e.saving_eur}
        />
      </div>
      <TextareaField id={id("commentaire")} name="comment" label="Commentaire" rows={2} defaultValue={f.pick("comment", expense?.comment)} errors={f.e.comment} />
      <FormMessage status={f.state.status === "error" ? "error" : "idle"} message={errorMessage(f.state)} />
      <Button type="submit" disabled={f.pending} className="w-full sm:w-auto sm:justify-self-start">
        {f.pending ? "Enregistrement…" : expense ? "Enregistrer les modifications" : "Ajouter la dépense"}
      </Button>
    </form>
  );
}

export function NewExpenseButton({ today }: { today: string }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <PlusIcon aria-hidden /> Nouvelle dépense
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title="Nouvelle dépense">
        <ExpenseForm today={today} onDone={close} />
      </Dialog>
    </>
  );
}

export function ExpenseActions({ expense, today }: { expense: Expense; today: string }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const close = () => setOpen(false);
  const remove = () => {
    if (!window.confirm(`Supprimer définitivement la dépense « ${expense.description} » ?`)) return;
    startTransition(async () => {
      const res = await deleteExpense(expense.id);
      if (res.ok) toast.success("Dépense supprimée.");
      else toast.error("La dépense n'a pas pu être supprimée.");
    });
  };
  return (
    <div className="flex shrink-0">
      <Button size="icon" variant="ghost" onClick={() => setOpen(true)} aria-label={`Modifier : ${expense.description}`}>
        <PencilIcon aria-hidden />
      </Button>
      <Button size="icon" variant="ghost" onClick={remove} disabled={pending} aria-label={`Supprimer : ${expense.description}`}>
        <Trash2Icon aria-hidden />
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title="Modifier la dépense">
        <ExpenseForm expense={expense} today={today} onDone={close} />
      </Dialog>
    </div>
  );
}

export function BudgetForm({ month, amount, monthLabel }: { month: string; amount: number | null; monthLabel: string }) {
  const f = useActionForm(saveBudget);
  return (
    <form key={f.key} action={f.formAction} className="flex flex-wrap items-end gap-2" noValidate>
      <input type="hidden" name="month" value={month} />
      <div className="w-60 max-w-full">
        <FormField id="budget-montant" name="amount_eur" label={`Budget de ${monthLabel} (€)`} inputMode="decimal" defaultValue={f.pick("amount_eur", num(amount))} errors={f.e.amount_eur} required />
      </div>
      <Button type="submit" variant="outline" disabled={f.pending}>
        {amount === null ? "Définir" : "Modifier"}
      </Button>
      <div className="basis-full">
        <FormMessage status={f.state.status === "error" ? "error" : "idle"} message={errorMessage(f.state)} />
      </div>
    </form>
  );
}
