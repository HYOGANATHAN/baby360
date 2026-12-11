"use client";

import { Trash2Icon } from "lucide-react";
import { useActionState, useEffect, useTransition } from "react";
import { toast } from "sonner";
import { CheckboxField, SelectField, TextareaField } from "@/components/forms/choice-fields";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { AVAILABILITY_LABEL, DIAPER_SIZES } from "@/lib/catalog/pricing";
import { PROMO_CATEGORIES } from "@/lib/catalog/promotions";
import { type FormState, initialFormState } from "@/lib/validation/auth";
import { deleteOffer, saveBrand, saveOffer, saveProduct, savePromotion, saveRetailer } from "./actions";

type Action = (prev: FormState, fd: FormData) => Promise<FormState>;
type Option = { value: string; label: string };

/**
 * État commun : message de succès en toast. Le formulaire est remonté après
 * chaque envoi (clé = numéro d'envoi) : il reprend les valeurs saisies après
 * une erreur — listes déroulantes comprises — et se vide après un ajout.
 */
function useAdminForm(action: Action) {
  const [state, formAction, pending] = useActionState(
    async (prev: FormState, fd: FormData): Promise<FormState> => ({ ...(await action(prev, fd)), nonce: (prev.nonce ?? 0) + 1 }),
    initialFormState,
  );
  useEffect(() => {
    if (state.status === "success") toast.success(state.message);
  }, [state]);
  const v = state.status === "error" ? state.values : undefined;
  const pick = (key: string, initial: string | number | null | undefined) => v?.[key] ?? (initial == null ? "" : String(initial));
  const checked = (key: string, initial: boolean) => (v ? v[key] === "on" : initial);
  return { state, formAction, pending, key: state.nonce ?? 0, e: state.fieldErrors ?? {}, pick, checked };
}

const errorMessage = (state: FormState) => (state.status === "error" ? state.message : undefined);
const num = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));

function Submit({ pending, label }: { pending: boolean; label: string }) {
  return (
    <Button type="submit" disabled={pending} className="justify-self-start">
      {pending ? "Enregistrement…" : label}
    </Button>
  );
}

export function BrandForm({ brand }: { brand?: { id: string; name: string } }) {
  const f = useAdminForm(saveBrand);
  const id = brand ? `marque-${brand.id}` : "marque-nouvelle";
  return (
    <form key={f.key} action={f.formAction} className="flex flex-wrap items-end gap-2" noValidate>
      {brand && <input type="hidden" name="id" value={brand.id} />}
      <div className="min-w-48 flex-1">
        <FormField id={`${id}-nom`} name="name" label={brand ? "Nom de la marque" : "Nouvelle marque"} defaultValue={f.pick("name", brand?.name)} errors={f.e.name} required />
      </div>
      <Submit pending={f.pending} label={brand ? "Renommer" : "Ajouter la marque"} />
      <div className="basis-full">
        <FormMessage status={f.state.status === "error" ? "error" : "idle"} message={errorMessage(f.state)} />
      </div>
    </form>
  );
}

export function RetailerForm({ retailer }: { retailer?: { id: string; name: string; website: string | null; is_active: boolean } }) {
  const f = useAdminForm(saveRetailer);
  const id = retailer ? `enseigne-${retailer.id}` : "enseigne-nouvelle";
  return (
    <form key={f.key} action={f.formAction} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end" noValidate>
      {retailer && <input type="hidden" name="id" value={retailer.id} />}
      <FormField id={`${id}-nom`} name="name" label={retailer ? "Nom" : "Nouvelle enseigne"} defaultValue={f.pick("name", retailer?.name)} errors={f.e.name} required />
      <FormField id={`${id}-site`} name="website" label="Site (https://…)" inputMode="url" defaultValue={f.pick("website", retailer?.website)} errors={f.e.website} />
      <CheckboxField name="is_active" label="Active" defaultChecked={f.checked("is_active", retailer?.is_active ?? true)} />
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <Submit pending={f.pending} label={retailer ? "Enregistrer" : "Ajouter l'enseigne"} />
        <FormMessage status={f.state.status === "error" ? "error" : "idle"} message={errorMessage(f.state)} />
      </div>
    </form>
  );
}

export type ProductInitial = {
  id: string;
  category_id: string;
  brand_id: string;
  name: string;
  range_name: string | null;
  size_label: string | null;
  weight_min_kg: number | null;
  weight_max_kg: number | null;
  units_per_pack: number | null;
  ean: string | null;
  description: string | null;
  image_url: string | null;
  source: string | null;
  is_demo: boolean;
  is_active: boolean;
  attributes: string;
};

export function ProductForm({ product, categories, brands }: { product?: ProductInitial; categories: Option[]; brands: Option[] }) {
  const f = useAdminForm(saveProduct);
  const p = product;
  return (
    <form key={f.key} action={f.formAction} className="grid gap-4" noValidate>
      {p && <input type="hidden" name="id" value={p.id} />}
      <FormMessage status={f.state.status === "error" ? "error" : "idle"} message={errorMessage(f.state)} />
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField name="category_id" label="Catégorie" options={categories} placeholder="Choisir…" defaultValue={f.pick("category_id", p?.category_id)} errors={f.e.category_id} />
        <SelectField name="brand_id" label="Marque" options={brands} placeholder="Choisir…" defaultValue={f.pick("brand_id", p?.brand_id)} errors={f.e.brand_id} />
        <FormField name="name" label="Nom du produit" defaultValue={f.pick("name", p?.name)} errors={f.e.name} required />
        <FormField name="range_name" label="Gamme (facultatif)" defaultValue={f.pick("range_name", p?.range_name)} errors={f.e.range_name} />
      </div>
      <fieldset className="grid gap-3 rounded-2xl border p-3 sm:grid-cols-4">
        <legend className="px-1 text-sm font-semibold">Couches : taille et conditionnement</legend>
        <SelectField
          name="size_label"
          label="Taille"
          options={DIAPER_SIZES.map((s) => ({ value: s, label: s }))}
          placeholder="—"
          defaultValue={f.pick("size_label", p?.size_label)}
          errors={f.e.size_label}
        />
        <FormField name="weight_min_kg" label="Poids min. (kg)" inputMode="decimal" defaultValue={f.pick("weight_min_kg", num(p?.weight_min_kg))} errors={f.e.weight_min_kg} />
        <FormField name="weight_max_kg" label="Poids max. (kg)" inputMode="decimal" defaultValue={f.pick("weight_max_kg", num(p?.weight_max_kg))} errors={f.e.weight_max_kg} />
        <FormField name="units_per_pack" label="Unités / paquet" inputMode="numeric" defaultValue={f.pick("units_per_pack", p?.units_per_pack)} errors={f.e.units_per_pack} />
        <p className="text-xs text-muted-foreground sm:col-span-4">Obligatoires pour des couches (taille et unités), facultatifs pour un équipement.</p>
      </fieldset>
      <TextareaField
        name="attributes"
        label="Caractéristiques (une par ligne)"
        hint="Format « Caractéristique : valeur », par exemple « Norme : R129 (i-Size) ». Pour un équipement de sécurité, indiquez la norme."
        rows={5}
        defaultValue={f.pick("attributes", p?.attributes)}
        errors={f.e.attributes}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField name="ean" label="EAN (facultatif)" inputMode="numeric" defaultValue={f.pick("ean", p?.ean)} errors={f.e.ean} />
        <FormField name="source" label="Source de l'information" defaultValue={f.pick("source", p?.source)} errors={f.e.source} />
        <FormField name="image_url" label="Image (https://…)" inputMode="url" defaultValue={f.pick("image_url", p?.image_url)} errors={f.e.image_url} />
      </div>
      <TextareaField name="description" label="Description (facultatif)" rows={3} defaultValue={f.pick("description", p?.description)} errors={f.e.description} />
      <div className="flex flex-wrap gap-x-6">
        <CheckboxField name="is_demo" label="Donnée fictive de démonstration" defaultChecked={f.checked("is_demo", p?.is_demo ?? true)} />
        <CheckboxField name="is_active" label="Visible par les parents" defaultChecked={f.checked("is_active", p?.is_active ?? true)} />
      </div>
      <Submit pending={f.pending} label={p ? "Enregistrer le produit" : "Créer le produit"} />
    </form>
  );
}

export type OfferInitial = {
  id: string;
  retailer_id: string;
  price_eur: number;
  promo_price_eur: number | null;
  shipping_eur: number | null;
  availability: string;
  merchant_url: string | null;
  is_demo: boolean;
};

export function OfferForm({ productId, offer, retailers }: { productId: string; offer?: OfferInitial; retailers: Option[] }) {
  const f = useAdminForm(saveOffer);
  const o = offer;
  const id = o ? `offre-${o.id}` : "offre-nouvelle";
  return (
    <form key={f.key} action={f.formAction} className="grid gap-3" noValidate aria-label={o ? "Modifier l'offre" : "Nouvelle offre"}>
      <input type="hidden" name="product_id" value={productId} />
      {o && <input type="hidden" name="id" value={o.id} />}
      <FormMessage status={f.state.status === "error" ? "error" : "idle"} message={errorMessage(f.state)} />
      <div className="grid gap-3 sm:grid-cols-4">
        <SelectField id={`${id}-enseigne`} name="retailer_id" label="Enseigne" options={retailers} placeholder="Choisir…" defaultValue={f.pick("retailer_id", o?.retailer_id)} errors={f.e.retailer_id} />
        <FormField id={`${id}-prix`} name="price_eur" label="Prix (€)" inputMode="decimal" defaultValue={f.pick("price_eur", num(o?.price_eur))} errors={f.e.price_eur} />
        <FormField id={`${id}-promo`} name="promo_price_eur" label="Prix promo (€)" inputMode="decimal" defaultValue={f.pick("promo_price_eur", num(o?.promo_price_eur))} errors={f.e.promo_price_eur} />
        <FormField id={`${id}-livraison`} name="shipping_eur" label="Livraison (€)" hint="Vide si inconnue" inputMode="decimal" defaultValue={f.pick("shipping_eur", num(o?.shipping_eur))} errors={f.e.shipping_eur} />
        <SelectField
          id={`${id}-dispo`}
          name="availability"
          label="Disponibilité"
          options={Object.entries(AVAILABILITY_LABEL).map(([value, label]) => ({ value, label }))}
          defaultValue={f.pick("availability", o?.availability ?? "in_stock")}
          errors={f.e.availability}
        />
        <div className="sm:col-span-3">
          <FormField id={`${id}-url`} name="merchant_url" label="Lien marchand (https://…)" inputMode="url" defaultValue={f.pick("merchant_url", o?.merchant_url)} errors={f.e.merchant_url} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <CheckboxField name="is_demo" label="Offre fictive" defaultChecked={f.checked("is_demo", o?.is_demo ?? true)} />
        <Submit pending={f.pending} label={o ? "Enregistrer l'offre" : "Ajouter l'offre"} />
      </div>
    </form>
  );
}

export function DeleteOfferButton({ id, label }: { id: string; label: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      variant="destructive"
      disabled={pending}
      onClick={() => {
        if (!window.confirm(`Supprimer l'offre « ${label} » ? Cette action est définitive.`)) return;
        start(async () => {
          const res = await deleteOffer(id);
          if (res.ok) toast.success("Offre supprimée.");
          else toast.error("L'offre n'a pas pu être supprimée.");
        });
      }}
    >
      <Trash2Icon aria-hidden />
      Supprimer l&apos;offre
    </Button>
  );
}

export type PromotionInitial = {
  id: string;
  retailer_id: string;
  product_id: string | null;
  title: string;
  category: string;
  original_price_eur: number;
  promo_price_eur: number;
  starts_on: string;
  ends_on: string;
  conditions: string | null;
  merchant_url: string | null;
  is_demo: boolean;
  is_active: boolean;
};

export function PromotionForm({
  promotion,
  retailers,
  products,
  todayKey,
}: {
  promotion?: PromotionInitial;
  retailers: Option[];
  products: Option[];
  todayKey: string;
}) {
  const f = useAdminForm(savePromotion);
  const p = promotion;
  return (
    <form key={f.key} action={f.formAction} className="grid gap-4" noValidate>
      {p && <input type="hidden" name="id" value={p.id} />}
      <FormMessage status={f.state.status === "error" ? "error" : "idle"} message={errorMessage(f.state)} />
      <FormField name="title" label="Titre" defaultValue={f.pick("title", p?.title)} errors={f.e.title} required />
      <div className="grid gap-3 sm:grid-cols-3">
        <SelectField name="retailer_id" label="Enseigne" options={retailers} placeholder="Choisir…" defaultValue={f.pick("retailer_id", p?.retailer_id)} errors={f.e.retailer_id} />
        <SelectField
          name="category"
          label="Catégorie"
          options={Object.entries(PROMO_CATEGORIES).map(([value, label]) => ({ value, label }))}
          placeholder="Choisir…"
          defaultValue={f.pick("category", p?.category)}
          errors={f.e.category}
        />
        <SelectField name="product_id" label="Produit lié (facultatif)" options={products} placeholder="Aucun" defaultValue={f.pick("product_id", p?.product_id)} errors={f.e.product_id} />
        <FormField name="original_price_eur" label="Prix d'origine (€)" inputMode="decimal" defaultValue={f.pick("original_price_eur", num(p?.original_price_eur))} errors={f.e.original_price_eur} />
        <FormField name="promo_price_eur" label="Prix promotionnel (€)" inputMode="decimal" defaultValue={f.pick("promo_price_eur", num(p?.promo_price_eur))} errors={f.e.promo_price_eur} />
        <div />
        <FormField name="starts_on" type="date" label="Début" defaultValue={f.pick("starts_on", p?.starts_on ?? todayKey)} errors={f.e.starts_on} />
        <FormField name="ends_on" type="date" label="Fin (incluse)" defaultValue={f.pick("ends_on", p?.ends_on)} errors={f.e.ends_on} />
      </div>
      <TextareaField name="conditions" label="Conditions (facultatif)" rows={2} defaultValue={f.pick("conditions", p?.conditions)} errors={f.e.conditions} />
      <FormField name="merchant_url" label="Lien marchand (https://…)" inputMode="url" defaultValue={f.pick("merchant_url", p?.merchant_url)} errors={f.e.merchant_url} />
      <div className="flex flex-wrap gap-x-6">
        <CheckboxField name="is_demo" label="Promotion fictive de démonstration" defaultChecked={f.checked("is_demo", p?.is_demo ?? true)} />
        <CheckboxField name="is_active" label="Active" defaultChecked={f.checked("is_active", p?.is_active ?? true)} />
      </div>
      <Submit pending={f.pending} label={p ? "Enregistrer la promotion" : "Créer la promotion"} />
    </form>
  );
}
