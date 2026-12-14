"use client";

import { ExternalLinkIcon, ListPlusIcon, TagIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ExternalOffer } from "@/lib/catalog/external-prices";
import { addEssentialToList, externalOffersFor } from "@/app/(app)/comparateur/essentiels/actions";

const euro = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });

export function EssentialActions({ id, name, canList, online }: { id: string; name: string; canList: boolean; online: boolean }) {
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
        {online && offers === null && (
          <Button type="button" variant="outline" size="sm" onClick={prices} disabled={pending} aria-label={`Voir les prix en ligne : ${name}`}>
            <TagIcon aria-hidden /> {pending ? "Recherche…" : "Prix en ligne"}
          </Button>
        )}
      </div>
      {error && (
        <p role="status" className="text-xs text-muted-foreground">
          {error}
        </p>
      )}
      {offers && (
        <ul className="grid gap-1 text-sm" aria-label={`Prix en ligne : ${name}`}>
          {offers.length === 0 && <li className="text-xs text-muted-foreground">Aucune offre trouvée.</li>}
          {offers.map((o) => (
            <li key={o.url} className="flex items-baseline justify-between gap-2">
              <a href={o.url} target="_blank" rel="noopener noreferrer nofollow" className="min-w-0 truncate underline-offset-4 hover:underline">
                {[o.brand, o.name].filter(Boolean).join(" ")}
                {o.merchant && <span className="text-muted-foreground"> · {o.merchant}</span>}
                <ExternalLinkIcon aria-hidden className="ml-1 inline size-3" />
              </a>
              <span className="shrink-0 font-semibold tabular-nums">{euro(o.priceEur)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
