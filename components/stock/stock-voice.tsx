"use client";

import { useState } from "react";
import { ListPlusIcon, PackagePlusIcon, RulerIcon } from "lucide-react";
import { addShoppingItem, recordPurchase, recountInventory } from "@/app/(app)/stocks/actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { VoiceCapture } from "@/components/voice/voice-capture";
import { shoppingLabel } from "@/lib/stock";
import { cn } from "@/lib/utils";
import { initialFormState } from "@/lib/validation/form-state";
import { STOCK_VOICE_EXAMPLES, type StockDraft, parseStockVoice } from "@/lib/voice/stock";
import { AddItemForm } from "./shopping-list";
import { PurchaseForm, RecountForm, type Stock } from "./stock-forms";

const ICONS: Record<StockDraft["action"], { icon: typeof RulerIcon; tone: string }> = {
  purchase: { icon: PackagePlusIcon, tone: "bg-sage-soft text-sage-strong" },
  recount: { icon: RulerIcon, tone: "bg-sky text-[#2f5d86]" },
  shopping: { icon: ListPlusIcon, tone: "bg-sand text-[#7a5a22]" },
};

function ActionIcon({ action }: { action: StockDraft["action"] }) {
  const { icon: Icon, tone } = ICONS[action];
  return (
    <span className={cn("grid size-10 shrink-0 place-items-center rounded-2xl", tone)} aria-hidden>
      <Icon className="size-5" />
    </span>
  );
}

const TITLES: Record<StockDraft["action"], string> = {
  purchase: "Ajouter un achat",
  recount: "Recompter le stock",
  shopping: "Ajouter à la liste de courses",
};

async function saveDraft(draft: StockDraft, today: string): Promise<string | null> {
  const fd = new FormData();
  let action = addShoppingItem;
  if (draft.action === "shopping") {
    fd.set("label", draft.label);
    if (draft.quantity) fd.set("quantity", draft.quantity);
  } else {
    if (!draft.inventoryId) return "Quel stock ? Touchez le crayon pour le choisir.";
    fd.set("inventory_id", draft.inventoryId);
    if (draft.action === "recount") {
      if (draft.counted === null) return "Quantité à préciser : touchez le crayon.";
      fd.set("counted", String(draft.counted).replace(".", ","));
      action = recountInventory;
    } else {
      if (draft.quantity === null) return "Quantité à préciser : touchez le crayon.";
      fd.set("quantity", String(draft.quantity).replace(".", ","));
      fd.set("spent_on", draft.spent_on > today ? today : draft.spent_on);
      if (draft.amount_eur !== undefined) fd.set("amount_eur", String(draft.amount_eur).replace(".", ","));
      if (draft.retailer_name) fd.set("retailer_name", draft.retailer_name);
      if (draft.saving_eur !== undefined) fd.set("saving_eur", String(draft.saving_eur).replace(".", ","));
      action = recordPurchase;
    }
  }
  const result = await action(initialFormState, fd);
  if (result.status === "success") return null;
  return result.message ?? Object.values(result.fieldErrors ?? {})[0]?.[0] ?? "Non enregistré.";
}

/** Saisie vocale des stocks : achats, recomptages et liste de courses. */
export function StockVoiceEntry({ stocks, today }: { stocks: Stock[]; today: string }) {
  const [editing, setEditing] = useState<StockDraft | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const close = () => {
    setEditing(null);
    setChosen(null);
  };
  const stockId = editing && editing.action !== "shopping" ? (chosen ?? editing.inventoryId) : null;
  const stock = stocks.find((s) => s.inventory_id === stockId) ?? null;

  return (
    <>
      <VoiceCapture
        buttonLabel="Dicter un achat ou un stock"
        description="Dites un achat, ce qu'il reste, ou ce qu'il faut ajouter à la liste de courses."
        examples={STOCK_VOICE_EXAMPLES}
        listLabel="Opérations comprises"
        count={(n) => (n > 1 ? `${n} opérations` : "1 opération")}
        savedMessage={(n) => (n > 1 ? `${n} opérations enregistrées.` : "1 opération enregistrée.")}
        interpret={(text) => parseStockVoice(text, new Date(), stocks)}
        summary={(d) => d.summary}
        icon={(d) => <ActionIcon action={d.action} />}
        save={(d) => saveDraft(d, today)}
        onEdit={setEditing}
      />
      <Dialog open={editing !== null} onOpenChange={(o) => !o && close()} title={editing ? TITLES[editing.action] : ""} description={stock?.name}>
        {editing && (
          <div className="grid gap-4">
            <p className="rounded-xl bg-sage-soft px-3 py-2.5 text-sm" role="status">
              J&apos;ai compris : <strong>{editing.summary}</strong>. Vérifiez, complétez si besoin, puis enregistrez.
            </p>
            {editing.action === "shopping" ? (
              <AddItemForm prefill={editing} onDone={close} idPrefix="voix-article" />
            ) : !stock ? (
              stocks.length === 0 ? (
                <p className="text-sm text-muted-foreground">Créez d&apos;abord un stock (« Nouveau stock »), puis dictez à nouveau.</p>
              ) : (
                <div className="grid gap-2">
                  <p className="text-sm font-medium">Pour quel stock ?</p>
                  <div className="flex flex-wrap gap-2">
                    {stocks.map((s) => (
                      <Button key={s.inventory_id} variant="outline" onClick={() => setChosen(s.inventory_id)}>
                        {shoppingLabel(s)}
                      </Button>
                    ))}
                  </div>
                </div>
              )
            ) : editing.action === "recount" ? (
              <RecountForm stock={stock} counted={editing.counted} onDone={close} />
            ) : (
              <PurchaseForm stock={stock} today={today} prefill={editing} onDone={close} />
            )}
          </div>
        )}
      </Dialog>
    </>
  );
}
