import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { AdminNav } from "./admin-nav";

export const metadata: Metadata = { title: "Administration" };

/**
 * Espace administrateur du catalogue. L'accès est vérifié côté serveur
 * (requireAdmin renvoie une 404 aux autres comptes) et l'écriture du
 * catalogue est de toute façon refusée par RLS à un non-administrateur.
 */
export default async function AdminPage() {
  await requireAdmin();
  const supabase = await createClient();
  const count = (table: "brands" | "retailers" | "products" | "product_offers" | "promotions") =>
    supabase.from(table).select("id", { count: "exact", head: true });
  const [brands, retailers, products, offers, promotions] = await Promise.all([
    count("brands"),
    count("retailers"),
    count("products"),
    count("product_offers"),
    count("promotions"),
  ]);
  const stats = [
    { label: "Produits", value: products.count, href: "/admin/produits" },
    { label: "Offres", value: offers.count, href: "/admin/produits" },
    { label: "Promotions", value: promotions.count, href: "/admin/promotions" },
    { label: "Marques", value: brands.count, href: "/admin/marques" },
    { label: "Enseignes", value: retailers.count, href: "/admin/marques" },
  ];
  return (
    <>
      <PageHeader title="Administration" description="Catalogue partagé, comptes des utilisateurs et données de toutes les tables." />
      <AdminNav current="accueil" />
      <ul className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {stats.map((s) => (
          <li key={s.label}>
            <Link href={s.href} className="block rounded-2xl focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
              <Card size="sm" className="hover:bg-muted/40">
                <CardContent>
                  <p className="text-xs font-medium text-muted-foreground">{s.label}</p>
                  <p className="text-2xl font-bold">{s.value ?? "—"}</p>
                </CardContent>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
      <Card>
        <CardContent className="grid gap-2 text-sm">
          <p>
            Les doublons sont refusés par la base (même marque, nom, gamme, taille et conditionnement). Un produit ou une
            promotion se <strong>désactive</strong> plutôt que de se supprimer, pour garder l&apos;historique des favoris.
          </p>
          <p className="text-muted-foreground">
            Cochez « donnée fictive » pour tout ce qui n&apos;a pas été relevé chez un vrai marchand : les parents verront la
            mention « fictifs de démonstration ».
          </p>
        </CardContent>
      </Card>
    </>
  );
}
