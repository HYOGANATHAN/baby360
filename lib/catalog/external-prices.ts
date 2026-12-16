import "server-only";
import { AZLABS_BASE_URL, type ExternalOffer, type GroceryUnit, parseGrocerySearch } from "@/lib/catalog/azlabs";

/**
 * Prix en supermarché par AZ Labs, activés quand AZLABS_API_KEY est définie
 * (Vercel, ou .env.local). La clé reste sur le serveur. Seuls les mots
 * génériques du produit (« lait 1er âge ») partent vers l'API, sans cookie ni
 * donnée de l'utilisateur ; pas de consentement d'analyse envoyé.
 * Réponses gardées 6 h en cache : moins de requêtes sur le quota du compte.
 */
export type { ExternalOffer };
export type ExternalPrices = { ok: true; offers: ExternalOffer[] } | { ok: false; reason: "quota" | "unavailable" };

export const externalPricesEnabled = () => Boolean(process.env.AZLABS_API_KEY);

export async function searchExternalPrices(query: string, unit?: GroceryUnit): Promise<ExternalPrices> {
  const key = process.env.AZLABS_API_KEY;
  const base = process.env.AZLABS_API_URL || AZLABS_BASE_URL;
  if (!key || !base.startsWith("https://")) return { ok: false, reason: "unavailable" };
  const url = new URL(`${base.replace(/\/+$/, "")}/search`);
  url.searchParams.set("q", query.slice(0, 80));
  url.searchParams.set("country", "FR");
  url.searchParams.set("store", "all");
  url.searchParams.set("limit", "10");
  try {
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${key}`,
        Accept: "application/json",
        "X-AZLabs-Client": "direct",
        "X-AZLabs-Integration": "app",
      },
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 6 * 3600 },
    });
    if (res.status === 429) return { ok: false, reason: "quota" };
    if (!res.ok) return { ok: false, reason: "unavailable" };
    const offers = parseGrocerySearch(await res.json(), { unit });
    return offers === null ? { ok: false, reason: "unavailable" } : { ok: true, offers };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}
