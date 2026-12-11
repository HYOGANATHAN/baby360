import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, SearchIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ADMIN_PAGE_SIZE, type AdminTablePage, isTableName, rowKey, tableLabel, toCellText } from "@/lib/admin/console";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { AdminNav } from "../../admin-nav";
import { Pagination } from "../../pagination";
import { RowActions } from "./row-forms";

export async function generateMetadata({ params }: PageProps<"/admin/donnees/[table]">): Promise<Metadata> {
  const { table } = await params;
  return { title: `Données · ${tableLabel(table)}` };
}

/** Colonnes affichées dans le tableau (les autres restent visibles dans « Modifier »). */
const MAX_COLUMNS = 6;

export default async function AdminTablePage({ params, searchParams }: PageProps<"/admin/donnees/[table]">) {
  await requireAdmin();
  const [{ table }, query] = await Promise.all([params, searchParams]);
  if (!isTableName(table)) notFound();
  const q = typeof query.q === "string" ? query.q.slice(0, 100) : "";
  const page = Math.max(1, Number(query.page) || 1);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_table_rows", {
    p_table: table,
    p_search: q,
    p_limit: ADMIN_PAGE_SIZE,
    p_offset: (page - 1) * ADMIN_PAGE_SIZE,
  });
  if (error?.code === "22023") notFound();
  const result = data as unknown as AdminTablePage | null;
  const shown = (result?.columns ?? []).filter((c) => !c.masked).slice(0, MAX_COLUMNS);

  return (
    <>
      <PageHeader title={tableLabel(table)} description={`Table ${table}${result ? ` · ${result.total} ligne${result.total > 1 ? "s" : ""}` : ""}`}>
        <Link href="/admin/donnees" className="inline-flex min-h-11 items-center gap-1.5 rounded-full border bg-white/80 px-4 text-sm font-semibold hover:bg-white">
          <ArrowLeftIcon className="size-4" aria-hidden /> Toutes les tables
        </Link>
      </PageHeader>
      <AdminNav current="donnees" />

      <form role="search" className="mb-4 flex flex-wrap items-end gap-2" action={`/admin/donnees/${table}`}>
        <div className="grid min-w-60 flex-1 gap-1.5">
          <label htmlFor="recherche-ligne" className="text-sm font-medium">
            Rechercher dans la table
          </label>
          <input
            id="recherche-ligne"
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Texte, identifiant, date…"
            className="h-11 w-full rounded-2xl border border-input bg-white/85 px-4 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
          />
        </div>
        <Button type="submit" variant="outline">
          <SearchIcon aria-hidden /> Rechercher
        </Button>
      </form>

      {!result ? (
        <p className="rounded-[28px] bg-low-soft p-5 text-sm font-medium text-low" role="alert">
          Cette table n&apos;a pas pu être chargée.
        </p>
      ) : result.rows.length === 0 ? (
        <p className="rounded-[28px] glass p-6 text-sm text-muted-foreground ring-1 ring-white/70" role="status">
          {q ? `Aucune ligne ne contient « ${q} ».` : "Cette table est vide."}
        </p>
      ) : (
        <>
          <div className="relative overflow-x-auto rounded-[28px] glass ring-1 ring-white/70" tabIndex={0} role="region" aria-label={`Lignes de ${tableLabel(table)}`}>
            <table className="w-full min-w-[720px] text-left text-sm">
              <caption className="sr-only">
                {tableLabel(table)}, page {page}
              </caption>
              <thead>
                <tr className="border-b text-xs text-muted-foreground">
                  {shown.map((c) => (
                    <th key={c.name} scope="col" className="p-3 font-mono font-medium">
                      {c.name}
                    </th>
                  ))}
                  <th scope="col" className="p-3 font-medium">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((row) => {
                  const key = rowKey(result.pk, row);
                  return (
                    <tr key={JSON.stringify(key)} className="border-b last:border-0 align-top">
                      {shown.map((c) => (
                        <td key={c.name} className="max-w-56 p-3 break-words">
                          {c.type === "boolean" && row[c.name] !== null ? (row[c.name] ? "Oui" : "Non") : toCellText(row[c.name])}
                        </td>
                      ))}
                      <td className="p-3">
                        <RowActions table={table} tableName={tableLabel(table)} columns={result.columns} row={row} rowKey={key} canDelete={result.can_delete} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination total={result.total} page={page} hrefFor={(p) => `/admin/donnees/${table}?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) })}`} />
        </>
      )}
    </>
  );
}
