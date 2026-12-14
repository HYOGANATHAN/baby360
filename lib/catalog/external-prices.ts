import "server-only";
import { z } from "zod";

/**
 * Source de prix externe (azlabs.ai) : branchement prêt, désactivé tant que
 * AZLABS_API_URL et AZLABS_API_KEY ne sont pas définis (Vercel). Seuls des mots
 * de recherche génériques (« poussette canne ») sont envoyés, jamais de donnée
 * de l'utilisateur. Réponse vérifiée, liens en https uniquement.
 *
 * Format de réponse supposé, À ADAPTER à la documentation de l'API :
 *   GET {AZLABS_API_URL}/products?q=<mots>&country=FR&limit=6   (Authorization: Bearer <clé>)
 *   → { items: [{ name, brand?, price_eur, merchant?, url, image_url? }] }
 */
export type ExternalOffer = { name: string; brand: string | null; priceEur: number; merchant: string | null; url: string };

const https = z.url().refine((u) => u.startsWith("https://"), "https");
const response = z.object({
  items: z
    .array(
      z.object({
        name: z.string().min(1).max(200),
        brand: z.string().max(100).nullish(),
        price_eur: z.number().positive().max(100_000),
        merchant: z.string().max(100).nullish(),
        url: https,
      }),
    )
    .max(50),
});

export const externalPricesEnabled = () => Boolean(process.env.AZLABS_API_URL && process.env.AZLABS_API_KEY);

export async function searchExternalPrices(query: string): Promise<ExternalOffer[] | null> {
  const base = process.env.AZLABS_API_URL;
  const key = process.env.AZLABS_API_KEY;
  if (!base || !key || !base.startsWith("https://")) return null;
  const url = new URL("products", base.endsWith("/") ? base : `${base}/`);
  url.searchParams.set("q", query.slice(0, 80));
  url.searchParams.set("country", "FR");
  url.searchParams.set("limit", "6");
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(6000),
      next: { revalidate: 6 * 3600 },
    });
    if (!res.ok) return null;
    const parsed = response.safeParse(await res.json());
    if (!parsed.success) return null;
    return parsed.data.items
      .map((i) => ({ name: i.name, brand: i.brand ?? null, priceEur: i.price_eur, merchant: i.merchant ?? null, url: i.url }))
      .sort((a, b) => a.priceEur - b.priceEur);
  } catch {
    return null;
  }
}
