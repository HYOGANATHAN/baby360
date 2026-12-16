import { ExternalLinkIcon } from "lucide-react";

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
