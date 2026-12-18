"use client";

import { CameraIcon, PackagePlusIcon, ScanBarcodeIcon, SearchIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { type ScanResult, type ScannedProduct, scanBarcode, scanPurchase } from "@/app/(app)/stocks/actions";
import { SelectField } from "@/components/forms/choice-fields";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { errorMessage, useActionForm } from "@/components/forms/use-action-form";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { formatBarcode, normalizeBarcode } from "@/lib/barcode/gtin";
import { OPEN_FACTS_SOURCES, stockNameFor } from "@/lib/barcode/product";
import { STOCK_CATEGORIES, formatQuantity, unitFor, type StockCategory } from "@/lib/stock";
import { cn } from "@/lib/utils";
import { InventoryForm, type Stock } from "./stock-forms";

type Found = Extract<ScanResult, { ok: true }>;
type Phase = { step: "capture" } | { step: "busy"; label: string } | { step: "result"; found: Found };

const decimal = (n?: number | null) => (n == null ? "" : String(n).replace(".", ","));

/**
 * Scan d'un produit : photo du code-barres (appareil photo du téléphone), ou chiffres
 * tapés. Code déjà associé : le stock s'affiche et on ajoute les paquets achetés.
 * Code nouveau : fiche du produit (bases ouvertes), puis création du stock pré-remplie
 * ou association à un stock existant.
 */
export function ScanBarcodeButton({ stocks, variant = "default" }: { stocks: Stock[]; variant?: "default" | "outline" }) {
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>({ step: "capture" });
  const [error, setError] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const run = useRef(0);
  const typedId = useId();

  function reset() {
    run.current++;
    setPhase({ step: "capture" });
    setError(null);
    setTyped("");
  }

  async function lookup(code: string, id: number) {
    setPhase({ step: "busy", label: `Recherche du produit ${formatBarcode(code)}…` });
    const result = await scanBarcode(code).catch(() => ({ ok: false as const, message: "Recherche impossible sans réseau. Réessayez." }));
    if (id !== run.current) return;
    if (!result.ok) {
      setError(result.message);
      setPhase({ step: "capture" });
      return;
    }
    setPhase({ step: "result", found: result });
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    const id = ++run.current;
    setError(null);
    setPhase({ step: "busy", label: "Lecture du code-barres…" });
    let code: string | null = null;
    try {
      const { decodeBarcodeFile } = await import("@/lib/barcode/decode");
      code = await decodeBarcodeFile(file);
    } catch {
      code = null;
    }
    if (id !== run.current) return;
    if (!code) {
      setError("Code-barres illisible sur cette photo. Reprenez-la de plus près, bien à plat, sans reflet, ou tapez les chiffres sous les barres.");
      setPhase({ step: "capture" });
      return;
    }
    await lookup(code, id);
  }

  function onTyped(e: React.FormEvent) {
    e.preventDefault();
    const code = normalizeBarcode(typed);
    if (!code) {
      setError("Code-barres invalide : tapez les 8 ou 13 chiffres sous les barres.");
      return;
    }
    setError(null);
    void lookup(code, ++run.current);
  }

  // Le contenu reste affiché pendant l'animation de fermeture ; il est remis à zéro à la prochaine ouverture.
  const close = () => {
    run.current++;
    setOpen(false);
  };

  return (
    <>
      <Button
        variant={variant}
        onClick={() => {
          reset();
          setOpen(true);
        }}
      >
        <ScanBarcodeIcon aria-hidden /> Scanner un produit
      </Button>
      <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : close())} title="Scanner un produit" description="Photographiez le code-barres du paquet : couches, lingettes, lait, soins.">
        {phase.step === "result" ? (
          <ScanOutcome found={phase.found} stocks={stocks} onDone={close} onAgain={reset} />
        ) : (
          <div className="grid gap-4">
            <label
              className={cn(buttonVariants({ size: "lg" }), "h-auto cursor-pointer py-4 text-base", phase.step === "busy" && "pointer-events-none opacity-60")}
              aria-disabled={phase.step === "busy"}
            >
              <CameraIcon className="size-5" aria-hidden /> Photographier le code-barres
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                disabled={phase.step === "busy"}
                onChange={(e) => {
                  void onPhoto(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            <p className="text-xs text-muted-foreground">Code-barres entier dans l&apos;image, net et bien éclairé ; la photo n&apos;est pas envoyée, elle est lue sur le téléphone.</p>
            {phase.step === "busy" && (
              <p className="rounded-xl bg-muted px-3 py-2.5 text-sm font-medium" role="status">
                {phase.label}
              </p>
            )}
            {error && (
              <p className="rounded-xl bg-warn-soft px-3 py-2.5 text-sm font-medium text-warn" role="alert">
                {error}
              </p>
            )}
            <form className="grid gap-2" onSubmit={onTyped}>
              <label htmlFor={typedId} className="text-sm font-medium">
                Ou tapez les chiffres du code-barres
              </label>
              <div className="flex gap-2">
                <input
                  id={typedId}
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={20}
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  placeholder="3 017620 422003"
                  className="min-w-0 flex-1 rounded-2xl border bg-white/80 px-3 py-2 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
                />
                <Button type="submit" variant="outline" disabled={phase.step === "busy" || !typed.trim()}>
                  <SearchIcon aria-hidden /> Rechercher
                </Button>
              </div>
            </form>
          </div>
        )}
      </Dialog>
    </>
  );
}

function ScanOutcome({ found, stocks, onDone, onAgain }: { found: Found; stocks: Stock[]; onDone: () => void; onAgain: () => void }) {
  const { known, product } = found;
  const [mode, setMode] = useState<"new" | "existing">("new");
  if (known) {
    const stock = stocks.find((s) => s.inventory_id === known.inventory_id);
    return (
      <div className="grid gap-4">
        <div className="grid gap-1 rounded-2xl bg-sage-soft p-3" role="status">
          <p className="text-sm font-semibold">Produit reconnu : {known.name}</p>
          {(known.product_name || known.brand) && <p className="text-xs text-muted-foreground">{[known.brand, known.product_name].filter(Boolean).join(" · ")}</p>}
          {stock && (
            <p className="text-sm">
              Il reste <strong>{formatQuantity(Math.max(0, stock.remaining))} {unitFor(stock.remaining, stock.unit)}</strong>.
            </p>
          )}
          <p className="text-xs text-muted-foreground">Code-barres {formatBarcode(found.barcode)}</p>
        </div>
        <ScanPurchaseForm barcode={found.barcode} stocks={stocks} inventoryId={known.inventory_id} packQuantity={known.pack_quantity} productName={known.product_name} brand={known.brand} onDone={onDone} />
        <Button variant="ghost" onClick={onAgain}>
          Scanner un autre produit
        </Button>
      </div>
    );
  }
  const prefillFor = (p: ScannedProduct | null) => {
    const category = (p?.category ?? null) as StockCategory | null;
    return {
      name: p ? stockNameFor({ name: p.name, brand: p.brand, sizeLabel: p.sizeLabel, category }) : "",
      category: category ?? "diapers",
      size_label: p?.sizeLabel ?? null,
      initial_quantity: p?.packQuantity ?? null,
      ml_per_unit: p?.mlPerUnit ?? null,
      // Déduction automatique proposée si aucun autre stock ne l'a déjà
      deduct_on_diaper_change: category === "diapers" && !stocks.some((s) => s.deduct_on_diaper_change),
      deduct_on_bottle: category === "formula" && p?.mlPerUnit != null && !stocks.some((s) => s.deduct_on_bottle),
      per_diaper_change: category === "wipes" && !stocks.some((s) => s.per_diaper_change != null) ? 2 : null,
      barcode: found.barcode,
      pack_quantity: p?.packQuantity ?? null,
      product_name: p ? p.name : null,
      brand: p?.brand ?? null,
    };
  };
  return (
    <div className="grid gap-4">
      {product ? (
        <ProductCard product={product} />
      ) : (
        <p className="rounded-2xl bg-muted px-3 py-2.5 text-sm" role="status">
          {found.lookupFailed
            ? "Les bases de produits ne répondent pas pour le moment. Vous pouvez tout de même associer ce code-barres à un stock."
            : "Produit introuvable dans les bases ouvertes. Indiquez son nom : ce code-barres sera reconnu au prochain scan."}{" "}
          <span className="whitespace-nowrap">Code {formatBarcode(found.barcode)}.</span>
        </p>
      )}
      {stocks.length > 0 && (
        <div className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1" role="radiogroup" aria-label="Que faire de ce produit ?">
          {(
            [
              ["new", "Nouveau stock"],
              ["existing", "Stock existant"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={mode === value}
              onClick={() => setMode(value)}
              className={cn("rounded-full px-3 py-2 text-sm font-semibold transition", mode === value ? "bg-white shadow-sm" : "text-muted-foreground")}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {mode === "existing" && stocks.length > 0 ? (
        <ScanPurchaseForm barcode={found.barcode} stocks={stocks} packQuantity={product?.packQuantity ?? null} productName={product?.name ?? null} brand={product?.brand ?? null} onDone={onDone} chooseStock />
      ) : (
        <InventoryForm prefill={prefillFor(product)} onDone={onDone} idPrefix={`scan-${found.barcode}`} />
      )}
      <Button variant="ghost" onClick={onAgain}>
        Scanner un autre produit
      </Button>
    </div>
  );
}

function ProductCard({ product }: { product: ScannedProduct }) {
  const source = OPEN_FACTS_SOURCES.find((s) => s.id === product.source);
  const category = product.category ? STOCK_CATEGORIES[product.category as StockCategory]?.label : null;
  return (
    <article aria-label={`Produit : ${product.name}`} className="flex gap-3 rounded-2xl bg-white/80 p-3 ring-1 ring-border">
      {product.image ? (
        // Vignette récupérée par le serveur (data:) : aucun site tiers contacté par le navigateur.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={product.image} alt="" className="size-20 shrink-0 rounded-xl bg-white object-contain" />
      ) : (
        <span className="grid size-20 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground" aria-hidden>
          <PackagePlusIcon className="size-7" />
        </span>
      )}
      <div className="grid min-w-0 content-start gap-0.5">
        <p className="font-semibold">{product.name}</p>
        <p className="text-sm text-muted-foreground">{[product.brand, product.quantityLabel].filter(Boolean).join(" · ")}</p>
        <p className="text-xs text-muted-foreground">
          {[category, product.packQuantity ? `${formatQuantity(product.packQuantity)} par paquet` : null, `code ${formatBarcode(product.barcode)}`].filter(Boolean).join(" · ")}
        </p>
        {source && <p className="text-[11px] text-muted-foreground">Fiche : {source.label} (base ouverte, licence ODbL)</p>}
      </div>
    </article>
  );
}

/** Associe le code-barres à un stock et ajoute les paquets achetés. */
function ScanPurchaseForm({
  barcode,
  stocks,
  inventoryId,
  packQuantity,
  productName,
  brand,
  chooseStock = false,
  onDone,
}: {
  barcode: string;
  stocks: Stock[];
  inventoryId?: string;
  packQuantity: number | null;
  productName: string | null;
  brand: string | null;
  chooseStock?: boolean;
  onDone: () => void;
}) {
  const f = useActionForm(scanPurchase);
  useEffect(() => {
    if (f.state.status === "success") onDone();
  }, [f.state, onDone]);
  const id = (k: string) => `scan-achat-${barcode}-${k}`;
  const stock = stocks.find((s) => s.inventory_id === inventoryId);
  return (
    <form key={f.key} action={f.formAction} className="grid gap-4" noValidate>
      <input type="hidden" name="barcode" value={barcode} />
      {productName && <input type="hidden" name="product_name" value={productName} />}
      {brand && <input type="hidden" name="brand" value={brand} />}
      {chooseStock ? (
        <SelectField
          id={id("stock")}
          name="inventory_id"
          label="Stock"
          placeholder="Choisir…"
          options={stocks.map((s) => ({ value: s.inventory_id, label: s.name }))}
          defaultValue={f.pick("inventory_id", null)}
          errors={f.e.inventory_id}
        />
      ) : (
        <input type="hidden" name="inventory_id" value={inventoryId} />
      )}
      <div className="grid grid-cols-2 gap-4">
        <FormField
          id={id("paquets")}
          name="packs"
          label="Paquets achetés"
          inputMode="numeric"
          hint="0 : associer sans ajouter."
          defaultValue={f.pick("packs", "1")}
          errors={f.e.packs}
        />
        <FormField
          id={id("contenance")}
          name="pack_quantity"
          label={`Par paquet${stock ? ` (${stock.unit})` : ""}`}
          inputMode="decimal"
          defaultValue={f.pick("pack_quantity", decimal(packQuantity))}
          errors={f.e.pack_quantity}
        />
      </div>
      <div className="grid gap-2">
        <FormMessage status={f.state.status === "error" ? "error" : "idle"} message={errorMessage(f.state)} />
        <Button type="submit" size="lg" disabled={f.pending}>
          <PackagePlusIcon aria-hidden /> {f.pending ? "Enregistrement…" : "Ajouter au stock"}
        </Button>
      </div>
    </form>
  );
}
