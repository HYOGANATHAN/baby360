"use client";

import { BabyIcon, CheckIcon, DropletIcon, DropletsIcon, ExternalLinkIcon, FlaskRoundIcon, ListPlusIcon, MilkIcon, RefreshCwIcon, TrophyIcon, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { type CompareResult, addCompareItemToList, compareOffers, setBrandPreferences } from "@/app/(app)/comparateur/actions";
import { StoreBadge, euro, offerLabel, unitEuro } from "@/components/catalog/offer-parts";
import { Button } from "@/components/ui/button";
import type { ExternalOffer } from "@/lib/catalog/azlabs";
import {
  COMPARE_ITEMS,
  type CompareItemId,
  DIAPER_SIZE_CHOICES,
  MAX_BRANDS,
  MILK_TYPES,
  type MilkType,
  PRICE_SITES,
  compareItem,
  compareQuery,
  knownBrands,
} from "@/lib/catalog/compare-items";
import { cn } from "@/lib/utils";

const ICONS: Record<CompareItemId, LucideIcon> = {
  couches: BabyIcon,
  lingettes: DropletsIcon,
  lait: MilkIcon,
  biberons: FlaskRoundIcon,
  serum: DropletIcon,
};

const chip = (active: boolean) =>
  cn(
    "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors",
    active ? "border-sage-strong bg-sage-soft text-foreground" : "bg-white/80 text-muted-foreground hover:bg-muted",
  );

/** Écart avec la meilleure offre au prix unitaire : « +18 % ». Sans prix unitaire (biberons), pas d'écart : un lot de 2 n'est pas « 2 fois plus cher ». */
function gap(o: ExternalOffer, best: ExternalOffer) {
  if (!o.unitPrice || !best.unitPrice || o.unitPrice.label !== best.unitPrice.label) return null;
  const pct = Math.round((o.unitPrice.eur / best.unitPrice.eur - 1) * 100);
  return pct > 0 ? `+${pct} %` : null;
}

function OfferPrice({ o, large }: { o: ExternalOffer; large?: boolean }) {
  return (
    <span className="grid justify-items-end gap-0.5 text-right tabular-nums">
      {o.unitPrice ? (
        <>
          <strong className={large ? "text-2xl" : undefined}>
            {unitEuro(o.unitPrice.eur)} <span className="text-xs font-normal">{o.unitPrice.label}</span>
          </strong>
          <span className="text-xs text-muted-foreground">
            {o.oldPriceEur && <s className="mr-1">{euro(o.oldPriceEur)}</s>}
            {euro(o.priceEur)} le paquet
          </span>
        </>
      ) : (
        <>
          <strong className={large ? "text-2xl" : undefined}>{euro(o.priceEur)}</strong>
          {o.oldPriceEur && <s className="text-xs text-muted-foreground">{euro(o.oldPriceEur)}</s>}
        </>
      )}
    </span>
  );
}

function OfferName({ o }: { o: ExternalOffer }) {
  const label = offerLabel(o);
  return o.url ? (
    <a href={o.url} target="_blank" rel="noopener noreferrer nofollow" className="underline-offset-4 hover:underline">
      {label}
      <ExternalLinkIcon aria-hidden className="ml-1 inline size-3" />
    </a>
  ) : (
    <>{label}</>
  );
}

export function Comparator({
  online,
  initialItem,
  initialPrefs,
  diaperSize,
  diaperBasis,
  initialMilk,
  firstName,
  canList,
}: {
  online: boolean;
  initialItem: CompareItemId;
  initialPrefs: Partial<Record<CompareItemId, string[]>>;
  diaperSize: number | null;
  diaperBasis: string | null;
  initialMilk: MilkType;
  firstName: string | null;
  canList: boolean;
}) {
  const [item, setItem] = useState<CompareItemId>(initialItem);
  const [prefs, setPrefs] = useState(initialPrefs);
  const [size, setSize] = useState<number | null>(diaperSize);
  const [milk, setMilk] = useState<MilkType>(initialMilk);
  const [results, setResults] = useState<Record<string, CompareResult>>({});
  const [loading, startLoading] = useTransition();
  const [saving, startSaving] = useTransition();
  const [adding, startAdding] = useTransition();
  const requested = useRef(new Set<string>());

  const current = compareItem(item);
  const brands = knownBrands(item, prefs[item]);
  const choice = { item, size: item === "couches" ? size : null, milk: item === "lait" ? milk : null };
  const key = `${item}|${brands.map((b) => b.label).join("+")}|${choice.size ?? ""}|${choice.milk ?? ""}`;
  const result = results[key];

  const load = (force = false) => {
    if (!online || (!force && requested.current.has(key))) return;
    requested.current.add(key);
    const k = key;
    startLoading(async () => {
      const res = await compareOffers(choice);
      setResults((r) => ({ ...r, [k]: res }));
    });
  };
  // Une recherche par choix (produit, marques, taille, lait), lancée après une courte pause pour
  // qu'une série de clics sur les marques n'en fasse qu'une ; les réponses sont gardées pour la visite.
  useEffect(() => {
    const timer = setTimeout(() => load(), 450);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Mobile : la barre de produits défile, le produit choisi reste visible.
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    nav.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [item]);

  const pick = (id: CompareItemId) => {
    setItem(id);
    const url = new URL(window.location.href);
    url.searchParams.set("produit", id);
    window.history.replaceState(null, "", url);
  };

  // Affichées tout de suite, enregistrées pour le foyer ensuite (remises comme avant si l'enregistrement échoue).
  const saveBrands = (labels: string[]) => {
    const target = item;
    const before = prefs[target];
    setPrefs((p) => ({ ...p, [target]: labels }));
    startSaving(async () => {
      const res = await setBrandPreferences(target, labels);
      if (!res.ok) {
        setPrefs((p) => ({ ...p, [target]: before }));
        toast.error(res.message);
      }
    });
  };
  const toggleBrand = (label: string) => {
    const chosen = brands.map((b) => b.label);
    if (chosen.includes(label)) saveBrands(chosen.filter((l) => l !== label));
    else if (chosen.length < MAX_BRANDS) saveBrands([...chosen, label]);
  };

  const addToList = () =>
    startAdding(async () => {
      const res = await addCompareItemToList(choice);
      if (res.ok) toast.success(res.message);
      else toast.error(res.message);
    });

  // Comparateurs publics : une seule recherche, avec la marque s'il n'y en a qu'une.
  const query = compareQuery(item, { brand: brands.length === 1 ? brands[0] : null, size: choice.size, milk: choice.milk });
  const offers = result?.ok ? result.offers : [];
  const [best, ...others] = offers;

  return (
    <div className="grid gap-4">
      <nav ref={nav} aria-label="Produits" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {COMPARE_ITEMS.map((i) => {
          const Icon = ICONS[i.id];
          return (
            <button key={i.id} type="button" onClick={() => pick(i.id)} aria-pressed={i.id === item} className={cn(chip(i.id === item), "shrink-0")}>
              <Icon aria-hidden className="size-4" />
              {i.label}
            </button>
          );
        })}
      </nav>

      <section aria-label={`Réglages : ${current.label}`} className="grid gap-4 rounded-[24px] glass p-4 ring-1 ring-white/70">
        <div className="grid content-start gap-1.5">
          <span id="marques-libelle" className="text-sm font-medium">
            Marques préférées <span className="font-normal text-muted-foreground">({MAX_BRANDS} au plus)</span>
          </span>
          <div role="group" aria-labelledby="marques-libelle" aria-describedby="marques-aide" className="flex flex-wrap gap-2">
            <button type="button" onClick={() => brands.length && saveBrands([])} aria-pressed={!brands.length} className={chip(!brands.length)}>
              Toutes
            </button>
            {current.brands.map((b) => {
              const on = brands.some((x) => x.label === b.label);
              return (
                <button
                  key={b.label}
                  type="button"
                  onClick={() => toggleBrand(b.label)}
                  aria-pressed={on}
                  disabled={!on && brands.length >= MAX_BRANDS}
                  className={cn(chip(on), "disabled:opacity-45")}
                >
                  {on && <CheckIcon aria-hidden className="size-3.5" />}
                  {b.label}
                </button>
              );
            })}
          </div>
          <p id="marques-aide" role="status" className="text-xs text-muted-foreground">
            {saving ? "Enregistrement…" : "Enregistrées pour toute la famille."}
            {brands.length >= MAX_BRANDS && ` ${MAX_BRANDS} marques choisies : retirez-en une pour en ajouter une autre.`}
          </p>
        </div>

        {item === "couches" && (
          <div className="grid content-start gap-1.5">
            <span id="taille-libelle" className="text-sm font-medium">
              Taille
            </span>
            <div role="group" aria-labelledby="taille-libelle" className="flex flex-wrap gap-2">
              {DIAPER_SIZE_CHOICES.map((s) => (
                <button key={s} type="button" onClick={() => setSize(s)} aria-pressed={size === s} className={chip(size === s)}>
                  T{s}
                  {s === diaperSize && <span className="rounded-md bg-sage px-1.5 text-[11px] font-semibold text-ink">conseillée</span>}
                </button>
              ))}
            </div>
            {diaperSize && diaperBasis && (
              <p className="text-xs text-muted-foreground">
                Taille {diaperSize} conseillée{firstName ? ` pour ${firstName}` : ""}, {diaperBasis}. Vérifiez le poids indiqué sur le paquet.
              </p>
            )}
          </div>
        )}

        {item === "lait" && (
          <div className="grid content-start gap-1.5">
            <span id="lait-libelle" className="text-sm font-medium">
              Formule
            </span>
            <div role="group" aria-labelledby="lait-libelle" className="flex flex-wrap gap-2">
              {(Object.keys(MILK_TYPES) as MilkType[]).map((m) => (
                <button key={m} type="button" onClick={() => setMilk(m)} aria-pressed={milk === m} className={chip(milk === m)}>
                  {MILK_TYPES[m].label}
                  {m === initialMilk && firstName && <span className="rounded-md bg-sage px-1.5 text-[11px] font-semibold text-ink">conseillée</span>}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">Le choix du lait se fait avec le pédiatre.</p>
          </div>
        )}
      </section>

      <section aria-label={`Prix : ${current.label}`} aria-busy={loading} className="grid gap-3">
        {!online ? (
          <p className="rounded-[24px] glass p-5 text-sm text-muted-foreground ring-1 ring-white/70">
            Les prix en supermarché ne sont pas activés sur ce site. Comparez sur les sites ci-dessous.
          </p>
        ) : loading && !result ? (
          <ul aria-label="Chargement des prix" className="grid gap-2">
            {[0, 1, 2].map((i) => (
              <li key={i} className="h-[4.5rem] animate-pulse rounded-2xl bg-white/60 ring-1 ring-border" />
            ))}
          </ul>
        ) : result && !result.ok ? (
          <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] glass p-5 text-sm ring-1 ring-white/70">
            {result.message}
            <Button type="button" variant="outline" size="sm" onClick={() => load(true)} disabled={loading}>
              <RefreshCwIcon aria-hidden /> Réessayer
            </Button>
          </div>
        ) : result?.ok ? (
          <>
            {result.notes.map((n) => (
              <p key={n} role="status" className="rounded-xl bg-sand px-3 py-2 text-xs text-ink">
                {n}
              </p>
            ))}
            {!best ? (
              <p className="rounded-[24px] glass p-5 text-sm text-muted-foreground ring-1 ring-white/70">Aucun prix trouvé en supermarché pour ce choix.</p>
            ) : (
              <>
                <article aria-label={`Meilleur prix : ${best.store}`} className="grid grid-cols-[auto_1fr] items-center gap-3 rounded-[24px] bg-primary/5 p-4 ring-2 ring-primary/40 sm:grid-cols-[auto_1fr_auto]">
                  <StoreBadge store={best.store} size="lg" />
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-primary">
                      <TrophyIcon aria-hidden className="size-3.5" /> Meilleur prix
                    </p>
                    <p className="text-lg font-bold">
                      {best.store}
                      {best.stock === "out_of_stock" && <span className="text-sm font-normal text-muted-foreground"> · en rupture</span>}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      <OfferName o={best} />
                    </p>
                    {best.promotion && <p className="text-sm font-medium">{best.promotion}</p>}
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <OfferPrice o={best} large />
                  </div>
                </article>
                {others.length > 0 && (
                  <ol aria-label="Autres enseignes" className="grid gap-2 text-sm">
                    {others.map((o) => (
                      <li key={`${o.store}|${o.name}|${o.priceEur}`} className="flex items-center gap-3 rounded-2xl bg-white/70 px-3 py-2.5 ring-1 ring-border">
                        <StoreBadge store={o.store} />
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold">
                            {o.store}
                            {o.stock === "out_of_stock" && <span className="font-normal text-muted-foreground"> · en rupture</span>}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            <OfferName o={o} />
                            {o.promotion && <span className="block font-medium text-foreground">{o.promotion}</span>}
                          </span>
                        </span>
                        <span className="grid justify-items-end gap-1">
                          {gap(o, best) && <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">{gap(o, best)}</span>}
                          <OfferPrice o={o} />
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </>
            )}
            <p className="text-xs text-muted-foreground">
              Prix relevés par AZ Labs, en magasin ou en drive : ils peuvent varier selon le lieu. Classés du moins cher au plus cher à l&apos;unité quand le paquet l&apos;indique.
            </p>
          </>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/50 px-3 py-2 text-sm">
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold">Voir aussi :</span>
            {PRICE_SITES.map((s) => (
              <a
                key={s.name}
                href={s.search(query)}
                target="_blank"
                rel="noopener noreferrer nofollow"
                aria-label={`Comparer sur ${s.name} : ${query} (nouvel onglet)`}
                className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
              >
                {s.name} <ExternalLinkIcon aria-hidden className="size-3" />
              </a>
            ))}
          </span>
          {canList && (
            <Button type="button" variant="outline" size="sm" onClick={addToList} disabled={adding || saving}>
              <ListPlusIcon aria-hidden /> Liste de courses
            </Button>
          )}
        </div>
      </section>
    </div>
  );
}
