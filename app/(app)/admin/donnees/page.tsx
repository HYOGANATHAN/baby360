import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRightIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { tableGroup, tableLabel } from "@/lib/admin/console";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { AdminNav } from "../admin-nav";

export const metadata: Metadata = { title: "Données" };

const GROUP_ORDER = ["Comptes et foyers", "Suivi", "Santé et calendrier", "Stocks et budget", "Catalogue", "Autres"];

export default async function AdminDataPage() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_tables");
  const tables = ((data as { table: string; rows: number }[] | null) ?? []).map((t) => ({ ...t, group: tableGroup(t.table) }));

  return (
    <>
      <PageHeader title="Données" description="Toutes les tables de l'application, toutes familles confondues." />
      <AdminNav current="donnees" />
      <p className="mb-5 rounded-[28px] bg-[linear-gradient(160deg,#fbe9c6,#fff8ea)] p-4 text-sm ring-1 ring-white/80">
        Ces données sont personnelles (et parfois médicales) : consultez-les seulement pour une raison de service
        (assistance, correction, suppression demandée). Chaque modification et suppression est enregistrée dans le journal
        d&apos;audit, avec votre compte.
      </p>
      {error ? (
        <p className="rounded-[28px] bg-low-soft p-5 text-sm font-medium text-low" role="alert">
          La liste des tables n&apos;a pas pu être chargée.
        </p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {GROUP_ORDER.filter((g) => tables.some((t) => t.group === g)).map((group) => (
            <section key={group} aria-labelledby={`groupe-${group}`} className="grid content-start gap-2 rounded-[28px] glass p-4 ring-1 ring-white/70">
              <h2 id={`groupe-${group}`} className="px-1 font-bold">
                {group}
              </h2>
              <ul className="grid gap-1">
                {tables
                  .filter((t) => t.group === group)
                  .map((t) => (
                    <li key={t.table}>
                      <Link
                        href={`/admin/donnees/${t.table}`}
                        className="flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2 text-sm hover:bg-white/80"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium">{tableLabel(t.table)}</span>
                          <span className="block font-mono text-xs text-muted-foreground">{t.table}</span>
                        </span>
                        <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-semibold tabular-nums">
                          {t.rows} ligne{t.rows > 1 ? "s" : ""}
                        </span>
                        <ChevronRightIcon className="size-4 text-muted-foreground" aria-hidden />
                      </Link>
                    </li>
                  ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
