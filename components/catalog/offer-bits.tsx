import { ExternalLinkIcon } from "lucide-react";
import { AVAILABILITY_LABEL, formatEuro } from "@/lib/catalog/pricing";
import { cn } from "@/lib/utils";

const AVAILABILITY_CLASS: Record<string, string> = {
  in_stock: "bg-ok-soft text-ink",
  limited: "bg-warn-soft text-ink",
  out_of_stock: "bg-low-soft text-ink",
  unknown: "bg-muted text-muted-foreground",
};

/** Disponibilité : texte + couleur (jamais la couleur seule). */
export function AvailabilityBadge({ value }: { value: string }) {
  return (
    <span className={cn("inline-flex rounded-md px-2 py-0.5 text-xs font-medium", AVAILABILITY_CLASS[value] ?? AVAILABILITY_CLASS.unknown)}>
      {AVAILABILITY_LABEL[value] ?? AVAILABILITY_LABEL.unknown}
    </span>
  );
}

/** Prix du paquet, barré si une promotion s'applique. */
export function PackPrice({ price, promo }: { price: number; promo: number | null }) {
  if (promo === null) return <>{formatEuro(price)}</>;
  return (
    <>
      <strong>{formatEuro(promo)}</strong>{" "}
      <s className="text-muted-foreground">
        <span className="sr-only">au lieu de </span>
        {formatEuro(price)}
      </s>
    </>
  );
}

/** Lien vers le site marchand : nouvel onglet, sans transmettre de référent. */
export function MerchantLink({ href, label }: { href: string | null; label: string }) {
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-sage-strong underline-offset-4 hover:underline"
    >
      {label}
      <ExternalLinkIcon aria-hidden className="size-4" />
      <span className="sr-only">(nouvel onglet)</span>
    </a>
  );
}
