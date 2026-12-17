import "server-only";
import { OPEN_FACTS_SOURCES, type ProductInfo, parseOpenFactsProduct } from "@/lib/barcode/product";

/**
 * Recherche d'un code-barres dans les bases ouvertes Open Food Facts (laits),
 * Open Beauty Facts (lingettes, soins) et Open Products Facts (couches), sans clé.
 * Seuls les chiffres du code-barres partent, depuis le serveur, sans cookie ni
 * donnée de l'utilisateur. Réponses gardées 7 jours en cache. La vignette du
 * produit est récupérée par le serveur et renvoyée en data: (le navigateur ne
 * contacte aucun site tiers, la CSP reste inchangée).
 *
 * PRODUCT_LOOKUP=off coupe la recherche (tests) ; OPEN_FACTS_API_URL remplace
 * les trois bases par une seule (faux serveur de test, https).
 */
const USER_AGENT = "Baby360/1.0 (application de suivi de bebe)";
const MAX_IMAGE_BYTES = 150_000;

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(6000),
    next: { revalidate: 7 * 86_400 },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`statut ${res.status}`);
  return res.json();
}

async function thumbnail(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, redirect: "error", signal: AbortSignal.timeout(5000), next: { revalidate: 7 * 86_400 } });
    const type = res.headers.get("content-type")?.split(";")[0].trim() ?? "";
    if (!res.ok || !/^image\/(jpeg|png|webp)$/.test(type)) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) return null;
    return `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;
  } catch {
    return null;
  }
}

export type ProductLookup = { ok: true; product: (ProductInfo & { image: string | null }) | null } | { ok: false };

export async function lookupOpenFacts(barcode: string): Promise<ProductLookup> {
  if (process.env.PRODUCT_LOOKUP === "off") return { ok: true, product: null };
  const override = process.env.OPEN_FACTS_API_URL;
  const fields = "product_name,product_name_fr,generic_name,generic_name_fr,brands,quantity,categories,categories_tags,image_front_small_url,image_small_url,image_front_url";
  let failures = 0;
  for (const source of OPEN_FACTS_SOURCES) {
    const base = override?.startsWith("https://") ? override.replace(/\/+$/, "") : `https://${source.host}`;
    try {
      const json = await fetchJson(`${base}/api/v2/product/${barcode}.json?fields=${fields}`);
      const product = json ? parseOpenFactsProduct(json, barcode, source.id) : null;
      if (product) return { ok: true, product: { ...product, image: product.imageUrl ? await thumbnail(product.imageUrl) : null } };
    } catch (error) {
      failures++;
      console.error(`Recherche ${source.label} : ${(error as Error)?.message ?? "erreur"}`);
    }
    if (override) break;
  }
  return failures === (override ? 1 : OPEN_FACTS_SOURCES.length) ? { ok: false } : { ok: true, product: null };
}
