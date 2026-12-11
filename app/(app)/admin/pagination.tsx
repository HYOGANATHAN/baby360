import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { ADMIN_PAGE_SIZE } from "@/lib/admin/console";

/** Pagination simple « précédente / suivante » (liens, fonctionne sans JavaScript). */
export function Pagination({ total, page, hrefFor }: { total: number; page: number; hrefFor: (page: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE));
  if (pages <= 1) return null;
  const link = "inline-flex min-h-11 items-center gap-1 rounded-full border bg-white/80 px-4 text-sm font-semibold hover:bg-white";
  return (
    <nav aria-label="Pagination" className="mt-4 flex flex-wrap items-center gap-3">
      {page > 1 && (
        <Link href={hrefFor(page - 1)} className={link}>
          <ChevronLeftIcon className="size-4" aria-hidden /> Précédente
        </Link>
      )}
      <span className="text-sm text-muted-foreground" aria-current="page">
        Page {page} sur {pages}
      </span>
      {page < pages && (
        <Link href={hrefFor(page + 1)} className={link}>
          Suivante <ChevronRightIcon className="size-4" aria-hidden />
        </Link>
      )}
    </nav>
  );
}
