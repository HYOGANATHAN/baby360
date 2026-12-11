import type { Metadata } from "next";
import Link from "next/link";
import { SearchIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ADMIN_PAGE_SIZE, type AdminUser } from "@/lib/admin/console";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatTime, parisDayKey } from "@/lib/time";
import { AdminNav, StatusPill } from "../admin-nav";
import { Pagination } from "../pagination";
import { UserActions } from "./user-forms";

export const metadata: Metadata = { title: "Utilisateurs" };

const when = (iso: string | null) => (iso ? `${formatDate(parisDayKey(new Date(iso)))} à ${formatTime(new Date(iso))}` : "jamais");

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/utilisateurs">) {
  const [{ user: me }, params] = await Promise.all([requireAdmin(), searchParams]);
  const q = typeof params.q === "string" ? params.q.slice(0, 100) : "";
  const page = Math.max(1, Number(params.page) || 1);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_users", { p_search: q, p_limit: ADMIN_PAGE_SIZE, p_offset: (page - 1) * ADMIN_PAGE_SIZE });
  const result = (data as { total: number; rows: AdminUser[] } | null) ?? { total: 0, rows: [] };

  return (
    <>
      <PageHeader title="Utilisateurs" description="Comptes, mots de passe, blocage et rôle administrateur. Chaque action est journalisée." />
      <AdminNav current="utilisateurs" />

      <form role="search" className="mb-4 flex flex-wrap items-end gap-2" action="/admin/utilisateurs">
        <div className="grid min-w-60 flex-1 gap-1.5">
          <label htmlFor="recherche-compte" className="text-sm font-medium">
            Rechercher un compte
          </label>
          <input
            id="recherche-compte"
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Adresse e-mail ou nom"
            className="h-11 w-full rounded-2xl border border-input bg-white/85 px-4 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
          />
        </div>
        <Button type="submit" variant="outline">
          <SearchIcon aria-hidden /> Rechercher
        </Button>
      </form>

      {error ? (
        <p className="rounded-[28px] bg-low-soft p-5 text-sm font-medium text-low" role="alert">
          La liste des comptes n&apos;a pas pu être chargée.
        </p>
      ) : (
        <>
          <p className="mb-3 text-sm text-muted-foreground" role="status">
            {result.total} compte{result.total > 1 ? "s" : ""}
            {q && <> pour « {q} » · <Link href="/admin/utilisateurs" className="font-semibold text-sage-strong hover:underline">tout afficher</Link></>}
          </p>
          <ul className="grid gap-3" aria-label="Comptes">
            {result.rows.map((u) => {
              const isSelf = u.id === me.id;
              return (
                <li key={u.id} className="grid gap-3 rounded-[28px] glass p-4 ring-1 ring-white/70">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold break-all">
                        {u.email ?? "(sans e-mail)"} {isSelf && <span className="text-sm font-normal text-muted-foreground">(vous)</span>}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {u.display_name ?? "Sans nom"}
                        {u.household_name && (
                          <>
                            {" "}· foyer « {u.household_name} » ({u.role === "owner" ? "propriétaire" : "parent"}, {u.household_members} membre
                            {u.household_members > 1 ? "s" : ""})
                          </>
                        )}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {u.is_admin && <StatusPill tone="ok">Administrateur</StatusPill>}
                      {u.blocked && <StatusPill tone="low">Bloqué</StatusPill>}
                      {!u.email_confirmed_at && <StatusPill tone="warn">E-mail non confirmé</StatusPill>}
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Créé le {when(u.created_at)} · dernière connexion : {when(u.last_sign_in_at)}
                  </p>
                  <UserActions
                    isSelf={isSelf}
                    user={{
                      id: u.id,
                      email: u.email,
                      name: u.display_name ?? "",
                      blocked: u.blocked,
                      isAdmin: u.is_admin,
                      sharedHousehold: u.household_members > 1,
                    }}
                  />
                </li>
              );
            })}
          </ul>
          <Pagination total={result.total} page={page} hrefFor={(p) => `/admin/utilisateurs?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) })}`} />
        </>
      )}
    </>
  );
}
