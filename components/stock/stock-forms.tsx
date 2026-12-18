"use client";

import { ListPlusIcon, MinusCircleIcon, PackagePlusIcon, PencilIcon, RulerIcon, Trash2Icon } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { CheckboxField, SelectField } from "@/components/forms/choice-fields";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { errorMessage, useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DIAPER_SIZES } from "@/lib/catalog/pricing";
import { STOCK_CATEGORIES, alertThreshold, formatQuantity, unitFor } from "@/lib/stock";
import { OPENED_FORMULA_DAYS } from "@/lib/reminders";
import type { FormState } from "@/lib/validation/form-state";
import {
  addStockToShoppingList,
  archiveInventory,
  recordPurchase,
  recordUse,
  recountInventory,
  saveInventory,
} from "@/app/(app)/stocks/actions";

export type Stock = {
  inventory_id: string;
  name: string;
  category: string;
  unit: string;
  size_label: string | null;
  remaining: number;
  deduct_on_diaper_change: boolean;
  expires_on?: string | null;
  opened_on?: string | null;
  deduct_on_bottle?: boolean;
  ml_per_unit?: number | null;
  alert_threshold?: number | null;
  per_diaper_change?: number | null;
  restock_level?: number | null;
};

/** Valeurs proposées à la création (code-barres photographié). */
export type InventoryPrefill = {
  name?: string;
  category?: string | null;
  size_label?: string | null;
  initial_quantity?: number | null;
  ml_per_unit?: number | null;
  deduct_on_bottle?: boolean;
  deduct_on_diaper_change?: boolean;
  per_diaper_change?: number | null;
  barcode?: string;
  pack_quantity?: number | null;
  product_name?: string | null;
  brand?: string | null;
};

const decimal = (n?: number | null) => (n == null ? null : String(n).replace(".", ","));

const CATEGORY_OPTIONS = Object.entries(STOCK_CATEGORIES).map(([value, c]) => ({ value, label: c.label }));
const SIZE_OPTIONS = DIAPER_SIZES.map((s) => ({ value: s, label: s }));

/** Ferme la fenêtre après un enregistrement réussi. */
function useCloseOnSuccess(state: FormState, onDone?: () => void) {
  useEffect(() => {
    if (state.status === "success") onDone?.();
  }, [state, onDone]);
}

function Footer({ pending, label, state }: { pending: boolean; label: string; state: FormState }) {
  return (
    <div className="grid gap-2">
      <FormMessage status={state.status === "error" ? "error" : "idle"} message={errorMessage(state)} />
      <Button type="submit" disabled={pending} className="w-full sm:w-auto sm:justify-self-start">
        {pending ? "Enregistrement…" : label}
      </Button>
    </div>
  );
}

export function InventoryForm({
  stock,
  prefill,
  onDone,
  idPrefix = "stock",
}: {
  stock?: Stock;
  prefill?: InventoryPrefill;
  onDone?: () => void;
  idPrefix?: string;
}) {
  const f = useActionForm(saveInventory);
  useCloseOnSuccess(f.state, onDone);
  const id = (k: string) => `${idPrefix}-${k}`;
  const auto = stock ? alertThreshold({ ...stock, alert_threshold: null }) : null;
  return (
    <form key={f.key} action={f.formAction} className="grid gap-4" noValidate>
      {stock && <input type="hidden" name="id" value={stock.inventory_id} />}
      {prefill?.barcode && (
        <>
          <input type="hidden" name="barcode" value={prefill.barcode} />
          {prefill.product_name && <input type="hidden" name="product_name" value={prefill.product_name} />}
          {prefill.brand && <input type="hidden" name="brand" value={prefill.brand} />}
        </>
      )}
      <FormField id={id("nom")} name="name" label="Nom" placeholder="Couches taille 3" defaultValue={f.pick("name", stock?.name ?? prefill?.name)} errors={f.e.name} required />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          id={id("categorie")}
          name="category"
          label="Catégorie"
          options={CATEGORY_OPTIONS}
          defaultValue={f.pick("category", stock?.category ?? prefill?.category ?? "diapers")}
          errors={f.e.category}
        />
        <SelectField
          id={id("taille")}
          name="size_label"
          label="Taille (couches)"
          placeholder="—"
          options={SIZE_OPTIONS}
          defaultValue={f.pick("size_label", stock?.size_label ?? prefill?.size_label)}
          errors={f.e.size_label}
        />
        <FormField
          id={id("unite")}
          name="unit"
          label="Unité"
          hint="Vide : celle de la catégorie (couches, lingettes…)."
          defaultValue={f.pick("unit", stock?.unit)}
          errors={f.e.unit}
        />
        {!stock && (
          <FormField
            id={id("quantite")}
            name="initial_quantity"
            label="Quantité actuelle"
            inputMode="decimal"
            hint="Ce que vous avez aujourd'hui."
            defaultValue={f.pick("initial_quantity", decimal(prefill?.initial_quantity))}
            errors={f.e.initial_quantity}
          />
        )}
        {prefill?.barcode && (
          <FormField
            id={id("paquet")}
            name="pack_quantity"
            label="Quantité par paquet"
            inputMode="decimal"
            hint="Ajoutée au stock à chaque scan de ce code-barres."
            defaultValue={f.pick("pack_quantity", decimal(prefill.pack_quantity))}
            errors={f.e.pack_quantity}
          />
        )}
        <FormField
          id={id("seuil")}
          name="alert_threshold"
          label="Seuil d'alerte (facultatif)"
          inputMode="decimal"
          hint={
            auto
              ? `Vide : 10 % du stock après le dernier achat (aujourd'hui ${formatQuantity(auto.value)} ${unitFor(auto.value, stock?.unit ?? "")}).`
              : "Vide : alerte à 10 % du stock après le dernier achat."
          }
          defaultValue={f.pick("alert_threshold", decimal(stock?.alert_threshold))}
          errors={f.e.alert_threshold}
        />
      </div>
      <fieldset className="grid gap-3 rounded-2xl border p-3">
        <legend className="px-1 text-sm font-medium">Lait infantile : déduit à chaque biberon</legend>
        <FormField
          id={id("ml-boite")}
          name="ml_per_unit"
          label="Ml de biberon par boîte"
          inputMode="decimal"
          hint="Inscrit sur la boîte (« permet de préparer … ml »), ou d'après la mesurette : environ 5 600 ml pour 800 g."
          defaultValue={f.pick("ml_per_unit", decimal(stock?.ml_per_unit ?? prefill?.ml_per_unit))}
          errors={f.e.ml_per_unit}
        />
        <div>
          <CheckboxField
            name="deduct_on_bottle"
            label="Retirer chaque biberon de lait infantile noté"
            defaultChecked={f.checked("deduct_on_bottle", stock?.deduct_on_bottle ?? prefill?.deduct_on_bottle ?? false)}
          />
          <p className={f.e.deduct_on_bottle ? "text-xs text-low" : "text-xs text-muted-foreground"}>
            {f.e.deduct_on_bottle?.[0] ?? "Un seul stock de lait à la fois : cocher ici décoche l'autre. Le reste s'affiche en boîtes et en ml."}
          </p>
        </div>
      </fieldset>
      <fieldset className="grid gap-3 rounded-2xl border p-3">
        <legend className="px-1 text-sm font-medium">Dates de la boîte (lait en poudre)</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            id={id("peremption")}
            name="expires_on"
            type="date"
            label="Date de péremption (facultatif)"
            hint="Rappel 7 jours avant."
            defaultValue={f.pick("expires_on", stock?.expires_on ?? null)}
            errors={f.e.expires_on}
          />
          <FormField
            id={id("ouverture")}
            name="opened_on"
            type="date"
            label="Ouverte le (facultatif)"
            hint={`Rappel avant ${OPENED_FORMULA_DAYS} jours d'ouverture.`}
            defaultValue={f.pick("opened_on", stock?.opened_on ?? null)}
            errors={f.e.opened_on}
          />
        </div>
      </fieldset>
      <FormField
        id={id("lingettes-change")}
        name="per_diaper_change"
        label="Lingettes : retirées à chaque change (facultatif)"
        inputMode="decimal"
        hint="Pour un stock de lingettes : 2 par exemple. Un seul stock de lingettes à la fois."
        defaultValue={f.pick("per_diaper_change", decimal(stock?.per_diaper_change ?? prefill?.per_diaper_change))}
        errors={f.e.per_diaper_change}
      />
      <div>
        <CheckboxField
          name="deduct_on_diaper_change"
          label="Déduire une couche à chaque change enregistré"
          defaultChecked={f.checked("deduct_on_diaper_change", stock?.deduct_on_diaper_change ?? prefill?.deduct_on_diaper_change ?? false)}
        />
        <p className={f.e.deduct_on_diaper_change ? "text-xs text-low" : "text-xs text-muted-foreground"}>
          {f.e.deduct_on_diaper_change?.[0] ?? "Un seul stock de couches à la fois : cocher ici décoche l'autre."}
        </p>
      </div>
      <Footer pending={f.pending} label={stock ? "Enregistrer" : "Créer le stock"} state={f.state} />
    </form>
  );
}

/** prefill : valeurs proposées (saisie vocale). */
export function PurchaseForm({
  stock,
  today,
  prefill,
  onDone,
}: {
  stock: Stock;
  today: string;
  prefill?: { quantity?: number | null; spent_on?: string; amount_eur?: number; retailer_name?: string; saving_eur?: number };
  onDone: () => void;
}) {
  const num = (n?: number | null) => (n == null ? null : String(n).replace(".", ","));
  const f = useActionForm(recordPurchase);
  useCloseOnSuccess(f.state, onDone);
  const id = (k: string) => `achat-${stock.inventory_id}-${k}`;
  return (
    <form key={f.key} action={f.formAction} className="grid gap-4" noValidate>
      <input type="hidden" name="inventory_id" value={stock.inventory_id} />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id={id("quantite")} name="quantity" label={`Quantité achetée (${stock.unit})`} inputMode="decimal" defaultValue={f.pick("quantity", num(prefill?.quantity))} errors={f.e.quantity} required />
        <FormField id={id("date")} name="spent_on" type="date" label="Date" max={today} defaultValue={f.pick("spent_on", prefill?.spent_on ?? today)} errors={f.e.spent_on} required />
        <FormField
          id={id("montant")}
          name="amount_eur"
          label="Montant payé (€)"
          inputMode="decimal"
          hint="Facultatif : ajouté aussi au budget."
          defaultValue={f.pick("amount_eur", num(prefill?.amount_eur))}
          errors={f.e.amount_eur}
        />
        <FormField id={id("enseigne")} name="retailer_name" label="Enseigne" defaultValue={f.pick("retailer_name", prefill?.retailer_name ?? null)} errors={f.e.retailer_name} />
        <FormField
          id={id("economie")}
          name="saving_eur"
          label="Économie réalisée (€)"
          inputMode="decimal"
          hint="Remise réellement obtenue, si vous la connaissez."
          defaultValue={f.pick("saving_eur", num(prefill?.saving_eur))}
          errors={f.e.saving_eur}
        />
      </div>
      <Footer pending={f.pending} label="Ajouter l'achat" state={f.state} />
    </form>
  );
}

export function RecountForm({ stock, counted, onDone }: { stock: Stock; counted?: number | null; onDone: () => void }) {
  const f = useActionForm(recountInventory);
  useCloseOnSuccess(f.state, onDone);
  return (
    <form key={f.key} action={f.formAction} className="grid gap-4" noValidate>
      <input type="hidden" name="inventory_id" value={stock.inventory_id} />
      <p className="text-sm text-muted-foreground">
        Selon l&apos;application : <strong className="text-foreground">{formatQuantity(stock.remaining)} {stock.unit}</strong>. Indiquez ce que vous comptez
        réellement ; l&apos;écart est enregistré comme ajustement.
      </p>
      <FormField id={`recompte-${stock.inventory_id}`} name="counted" label={`Quantité comptée (${stock.unit})`} inputMode="decimal" defaultValue={f.pick("counted", counted == null ? null : String(counted).replace(".", ","))} errors={f.e.counted} required />
      <Footer pending={f.pending} label="Corriger le stock" state={f.state} />
    </form>
  );
}

/** Utilisation notée à la main (sérum, crème, coton…). */
export function UseForm({ stock, onDone }: { stock: Stock; onDone: () => void }) {
  const f = useActionForm(recordUse);
  useCloseOnSuccess(f.state, onDone);
  return (
    <form key={f.key} action={f.formAction} className="grid gap-4" noValidate>
      <input type="hidden" name="inventory_id" value={stock.inventory_id} />
      <FormField
        id={`utilisation-${stock.inventory_id}`}
        name="quantity"
        label={`Quantité utilisée (${stock.unit})`}
        inputMode="decimal"
        defaultValue={f.pick("quantity", "1")}
        errors={f.e.quantity}
        required
      />
      <Footer pending={f.pending} label="Retirer du stock" state={f.state} />
    </form>
  );
}

type Panel = "achat" | "recompte" | "modifier" | "utilisation" | null;

/** Actions d'une carte de stock : achat, recomptage, modification, retrait. */
export function StockActions({ stock, today }: { stock: Stock; today: string }) {
  const [panel, setPanel] = useState<Panel>(null);
  const [pending, startTransition] = useTransition();
  const close = () => setPanel(null);
  const archive = () => {
    if (!window.confirm(`Retirer le stock « ${stock.name} » ? Son historique est conservé, mais il ne sera plus suivi.`)) return;
    startTransition(async () => {
      const res = await archiveInventory(stock.inventory_id);
      if (res.ok) toast.success("Stock retiré.");
      else toast.error("Le stock n'a pas pu être retiré.");
    });
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => setPanel("achat")} aria-label={`Ajouter un achat : ${stock.name}`}>
        <PackagePlusIcon aria-hidden /> Achat
      </Button>
      <Button variant="outline" onClick={() => setPanel("utilisation")} aria-label={`Utilisé : ${stock.name}`}>
        <MinusCircleIcon aria-hidden /> Utilisé
      </Button>
      <Button variant="outline" onClick={() => setPanel("recompte")} aria-label={`Recompter : ${stock.name}`}>
        <RulerIcon aria-hidden /> Recompter
      </Button>
      <Button size="icon" variant="ghost" onClick={() => setPanel("modifier")} aria-label={`Modifier : ${stock.name}`}>
        <PencilIcon aria-hidden />
      </Button>
      <Button size="icon" variant="ghost" onClick={archive} disabled={pending} aria-label={`Retirer : ${stock.name}`}>
        <Trash2Icon aria-hidden />
      </Button>

      <Dialog open={panel === "achat"} onOpenChange={(o) => !o && close()} title="Ajouter un achat" description={stock.name}>
        <PurchaseForm stock={stock} today={today} onDone={close} />
      </Dialog>
      <Dialog open={panel === "utilisation"} onOpenChange={(o) => !o && close()} title="Noter une utilisation" description={stock.name}>
        <UseForm stock={stock} onDone={close} />
      </Dialog>
      <Dialog open={panel === "recompte"} onOpenChange={(o) => !o && close()} title="Recompter le stock" description={stock.name}>
        <RecountForm stock={stock} onDone={close} />
      </Dialog>
      <Dialog open={panel === "modifier"} onOpenChange={(o) => !o && close()} title="Modifier le stock" description={stock.name}>
        <InventoryForm stock={stock} onDone={close} idPrefix={`modifier-${stock.inventory_id}`} />
      </Dialog>
    </div>
  );
}

/** Ajoute le produit d'un stock à la liste de courses (sans doublon). */
export function AddToListButton({ inventoryId, name }: { inventoryId: string; name: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="outline"
      disabled={pending}
      aria-label={`Ajouter à la liste de courses : ${name}`}
      onClick={() =>
        startTransition(async () => {
          const res = await addStockToShoppingList(inventoryId);
          if (res.ok) toast.success(res.message);
          else toast.error(res.message);
        })
      }
    >
      <ListPlusIcon aria-hidden /> Liste de courses
    </Button>
  );
}

/** Création d'un stock dans une fenêtre. */
export function NewStockButton({ variant = "default" }: { variant?: "default" | "outline" }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)}>
        <PackagePlusIcon aria-hidden /> Nouveau stock
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title="Nouveau stock">
        <InventoryForm onDone={close} idPrefix="nouveau-stock" />
      </Dialog>
    </>
  );
}
