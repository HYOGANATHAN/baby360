"use client";

import { ListPlusIcon, Trash2Icon } from "lucide-react";
import { useEffect, useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { errorMessage, useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { addShoppingItem, clearDoneItems, setShoppingItemDone } from "@/app/(app)/stocks/actions";

type Item = { id: string; label: string; quantity: string | null; done_at: string | null };

/** prefill / onDone : article proposé par la saisie vocale, fenêtre fermée après l'ajout. */
export function AddItemForm({ prefill, onDone, idPrefix = "article" }: { prefill?: { label: string; quantity?: string }; onDone?: () => void; idPrefix?: string } = {}) {
  const f = useActionForm(addShoppingItem);
  useEffect(() => {
    if (f.state.status === "success") onDone?.();
  }, [f.state, onDone]);
  return (
    <form key={f.key} action={f.formAction} className="grid gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end" noValidate>
      <FormField id={idPrefix} name="label" label="Article" placeholder="Couches T3" defaultValue={f.pick("label", prefill?.label ?? null)} errors={f.e.label} required />
      <FormField id={`${idPrefix}-quantite`} name="quantity" label="Quantité" placeholder="2 paquets" defaultValue={f.pick("quantity", prefill?.quantity ?? null)} errors={f.e.quantity} />
      <Button type="submit" disabled={f.pending}>
        <ListPlusIcon aria-hidden /> Ajouter
      </Button>
      <div className="sm:col-span-3">
        <FormMessage status={f.state.status === "error" ? "error" : "idle"} message={errorMessage(f.state)} />
      </div>
    </form>
  );
}

/** Liste partagée du foyer : cocher un article le passe en « acheté » (tous les membres qui ont accès aux stocks le voient). */
export function ShoppingList({ items }: { items: Item[] }) {
  const [optimistic, setDone] = useOptimistic(items, (state, { id, done }: { id: string; done: boolean }) =>
    state.map((i) => (i.id === id ? { ...i, done_at: done ? new Date().toISOString() : null } : i)),
  );
  const [pending, startTransition] = useTransition();
  const toBuy = optimistic.filter((i) => !i.done_at);
  const bought = optimistic.filter((i) => i.done_at);

  const toggle = (item: Item, done: boolean) =>
    startTransition(async () => {
      setDone({ id: item.id, done });
      const res = await setShoppingItemDone(item.id, done);
      if (!res.ok) toast.error("La liste n'a pas pu être mise à jour.");
    });

  const clear = () => {
    if (!window.confirm(`Supprimer définitivement ${bought.length === 1 ? "l'article acheté" : `les ${bought.length} articles achetés`} de la liste ?`)) return;
    startTransition(async () => {
      const res = await clearDoneItems();
      if (res.ok) toast.success(res.count === 1 ? "1 article retiré." : `${res.count} articles retirés.`);
      else toast.error("Les articles n'ont pas pu être retirés.");
    });
  };

  const row = (item: Item) => (
    <li key={item.id}>
      <label className="flex min-h-12 cursor-pointer items-center gap-3 px-4 py-2">
        <input
          type="checkbox"
          checked={Boolean(item.done_at)}
          onChange={(e) => toggle(item, e.target.checked)}
          className="size-5 shrink-0 accent-[var(--sage-strong)]"
        />
        <span className={cn("flex-1", item.done_at && "text-muted-foreground line-through")}>{item.label}</span>
        {item.quantity && <span className="text-sm text-muted-foreground">{item.quantity}</span>}
      </label>
    </li>
  );

  return (
    <div className="grid gap-5">
      <section aria-labelledby="a-acheter">
        <h2 id="a-acheter" className="mb-2 text-lg font-bold">
          À acheter <span className="text-base font-semibold text-muted-foreground">({toBuy.length})</span>
        </h2>
        {toBuy.length === 0 ? (
          <p className="rounded-[28px] glass ring-1 ring-white/70 p-4 text-sm text-muted-foreground">Rien à acheter pour l&apos;instant.</p>
        ) : (
          <ul aria-label="À acheter" className="divide-y rounded-[28px] glass ring-1 ring-white/70">
            {toBuy.map(row)}
          </ul>
        )}
      </section>
      {bought.length > 0 && (
        <section aria-labelledby="achetes">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 id="achetes" className="text-lg font-bold">
              Achetés <span className="text-base font-semibold text-muted-foreground">({bought.length})</span>
            </h2>
            <Button variant="outline" onClick={clear} disabled={pending}>
              <Trash2Icon aria-hidden /> Vider les articles achetés
            </Button>
          </div>
          <ul aria-label="Achetés" className="divide-y rounded-[28px] glass ring-1 ring-white/70">
            {bought.map(row)}
          </ul>
        </section>
      )}
    </div>
  );
}
