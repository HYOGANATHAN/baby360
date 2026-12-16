"use client";

import { ExternalLinkIcon, ListPlusIcon, StoreIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { storeLogo } from "@/lib/catalog/store-logos";
import { cn } from "@/lib/utils";
import type { ExternalOffer } from "@/lib/catalog/azlabs";
import { addEssentialToList, externalOffersFor } from "@/app/(app)/comparateur/essentiels/actions";

const euro = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
/** « 1,2 kg » et « 1.2kg » : même contenance, inutile de la répéter. */
const squash = (s: string) => s.toLowerCase().replace(/\s/g, "").replace(",", ".");
/** Pastille de l'enseigne (sans son logo) : « E.Leclerc » → « EL ». */
const initials = (store: string) =>
  store
    .split(/[\s.'’-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
/** Logo de l'enseigne s'il est fourni (public/enseignes), sinon ses initiales. */
function StoreBadge({ store }: { store: string }) {
  const logo = storeLogo(store);
  return (
    <span aria-hidden className="flex h-11 w-[4.5rem] shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white px-1.5 py-1 text-xs font-bold text-muted-foreground ring-1 ring-border">
      {logo ? (
        // Fichier local et statique : next/image n'apporte rien ici. Boîte flexible de hauteur fixe :
        // h-full / w-full s'y résolvent, et object-contain réduit les logos hauts (Aldi, Picard) sans les couper.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo} alt="" className="h-full w-full object-contain" loading="lazy" decoding="async" />
      ) : (
        initials(store)
      )}
    </span>
  );
}
/** Prix unitaire : 3 décimales sous 1 € (« 0,329 € la couche »), sinon 2. */
const unitEuro = (n: number) =>
  n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: n < 1 ? 3 : 2 });

export function EssentialActions({ id, name, canList, grocery }: { id: string; name: string; canList: boolean; grocery: boolean }) {
  const [pending, startTransition] = useTransition();
  const [offers, setOffers] = useState<ExternalOffer[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const add = () =>
    startTransition(async () => {
      const res = await addEssentialToList(id);
      if (res.ok) toast.success(res.message);
      else toast.error(res.message);
    });
  const prices = () =>
    startTransition(async () => {
      setError(null);
      const res = await externalOffersFor(id);
      if (res.ok) {
        setOffers(res.offers);
        setNote(res.note);
      } else setError(res.message);
    });

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        {canList && (
          <Button type="button" variant="outline" size="sm" onClick={add} disabled={pending} aria-label={`Ajouter à la liste de courses : ${name}`}>
            <ListPlusIcon aria-hidden /> Liste de courses
          </Button>
        )}
        {grocery && offers === null && (
          <Button type="button" variant="outline" size="sm" onClick={prices} disabled={pending} aria-label={`Prix en supermarché : ${name}`}>
            <StoreIcon aria-hidden /> {pending ? "Recherche…" : "Prix en supermarché"}
          </Button>
        )}
      </div>
      {error && (
        <p role="status" className="text-xs text-muted-foreground">
          {error}
        </p>
      )}
      {offers && (
        <div className="grid gap-1">
          {note && <p className="text-xs font-medium">{note}</p>}
          <ul className="grid gap-2 text-sm" aria-label={`Prix en supermarché : ${name}`}>
            {offers.length === 0 && <li className="text-xs text-muted-foreground">Aucun prix trouvé en supermarché.</li>}
            {offers.map((o, i) => {
              const label = o.size && !squash(o.name).includes(squash(o.size)) ? `${o.name} · ${o.size}` : o.name;
              const cheapest = i === 0 && o.stock !== "out_of_stock" && offers.length > 1;
              return (
                <li
                  key={`${o.store}|${o.name}|${o.priceEur}`}
                  className={cn(
                    "flex items-center gap-3 rounded-2xl bg-white/70 px-3 py-2.5 ring-1",
                    cheapest ? "bg-primary/5 ring-primary/40" : "ring-border",
                  )}
                >
                  <StoreBadge store={o.store} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">
                      {o.store}
                      {o.stock === "out_of_stock" && <span className="font-normal text-muted-foreground"> · en rupture</span>}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {o.url ? (
                        <a href={o.url} target="_blank" rel="noopener noreferrer nofollow" className="underline-offset-4 hover:underline">
                          {label}
                          <ExternalLinkIcon aria-hidden className="ml-1 inline size-3" />
                        </a>
                      ) : (
                        label
                      )}
                      {o.promotion && <span className="block font-medium text-foreground">{o.promotion}</span>}
                    </span>
                  </span>
                  <span className="grid shrink-0 justify-items-end gap-1 text-right tabular-nums">
                    {cheapest && (
                      <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary-foreground">Le moins cher</span>
                    )}
                    {o.unitPrice ? (
                      <>
                        <strong>
                          {unitEuro(o.unitPrice.eur)} <span className="text-xs font-normal">{o.unitPrice.label}</span>
                        </strong>
                        <span className="text-xs text-muted-foreground">
                          {o.oldPriceEur && <s className="mr-1">{euro(o.oldPriceEur)}</s>}
                          {euro(o.priceEur)} le paquet
                        </span>
                      </>
                    ) : (
                      <>
                        <strong>{euro(o.priceEur)}</strong>
                        {o.oldPriceEur && <s className="text-xs text-muted-foreground">{euro(o.oldPriceEur)}</s>}
                      </>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted-foreground">Prix relevés par AZ Labs, en magasin ou en drive : ils peuvent varier selon le lieu. Classés du moins cher au plus cher à l&apos;unité.</p>
        </div>
      )}
    </div>
  );
}
