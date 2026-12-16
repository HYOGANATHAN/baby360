import { storeLogo } from "@/lib/catalog/store-logos";
import { cn } from "@/lib/utils";

export const euro = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });

/** Prix unitaire : 3 décimales sous 1 € (« 0,148 € la couche »), sinon 2. */
export const unitEuro = (n: number) =>
  n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: n < 1 ? 3 : 2 });

/** « 1,2 kg » et « 1.2kg » : même contenance, inutile de la répéter. */
const squash = (s: string) => s.toLowerCase().replace(/\s/g, "").replace(",", ".");

/** Nom de l'offre, avec sa contenance si le nom ne la dit pas déjà. */
export const offerLabel = (o: { name: string; size: string | null }) =>
  o.size && !squash(o.name).includes(squash(o.size)) ? `${o.name} · ${o.size}` : o.name;

/** Pastille de l'enseigne (sans son logo) : « E.Leclerc » → « EL ». */
const initials = (store: string) =>
  store
    .split(/[\s.'’-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");

/** Logo de l'enseigne s'il est fourni (public/enseignes), sinon ses initiales. */
export function StoreBadge({ store, size = "md" }: { store: string; size?: "md" | "lg" }) {
  const logo = storeLogo(store);
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white px-1.5 py-1 font-bold text-muted-foreground ring-1 ring-border",
        size === "lg" ? "h-14 w-24 text-sm" : "h-11 w-[4.5rem] text-xs",
      )}
    >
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
