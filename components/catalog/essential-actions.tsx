"use client";

import { ExternalLinkIcon, ListPlusIcon, StoreIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ExternalOffer } from "@/lib/catalog/azlabs";
import { addEssentialToList, externalOffersFor } from "@/app/(app)/comparateur/essentiels/actions";

const euro = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });

export function EssentialActions({ id, name, canList, grocery }: { id: string; name: string; canList: boolean; grocery: boolean }) {
  const [pending, startTransition] = useTransition();
  const [offers, setOffers] = useState<ExternalOffer[] | null>(null);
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
      if (res.ok) setOffers(res.offers);
      else setError(res.message);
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
          <ul className="grid gap-1.5 text-sm" aria-label={`Prix en supermarché : ${name}`}>
            {offers.length === 0 && <li className="text-xs text-muted-foreground">Aucun prix trouvé en supermarché.</li>}
            {offers.map((o) => {
              const label = [o.name, o.size].filter(Boolean).join(" · ");
              return (
                <li key={`${o.store}|${o.name}|${o.priceEur}`} className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0">
                    {o.url ? (
                      <a href={o.url} target="_blank" rel="noopener noreferrer nofollow" className="underline-offset-4 hover:underline">
                        {label}
                        <ExternalLinkIcon aria-hidden className="ml-1 inline size-3" />
                      </a>
                    ) : (
                      label
                    )}
                    <span className="block text-xs text-muted-foreground">
                      {o.store}
                      {!o.inStock && " · en rupture"}
                      {o.promotion && ` · ${o.promotion}`}
                    </span>
                  </span>
                  <span className="shrink-0 text-right tabular-nums">
                    <strong>{euro(o.priceEur)}</strong>
                    {o.oldPriceEur && <s className="block text-xs text-muted-foreground">{euro(o.oldPriceEur)}</s>}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted-foreground">Prix relevés par AZ Labs, en magasin ou en drive : ils peuvent varier selon le lieu.</p>
        </div>
      )}
    </div>
  );
}
