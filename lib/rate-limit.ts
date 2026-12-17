import "server-only";
import { createClient } from "@/lib/supabase/server";

/**
 * Limites par utilisateur, comptées en base (communes à toutes les instances
 * du serveur). En plus des limites de Supabase Auth sur la connexion.
 */
export const RATE_LIMITS = {
  invitation: { limit: 10, windowSeconds: 3600 },
  document: { limit: 30, windowSeconds: 3600 },
  photo: { limit: 20, windowSeconds: 3600 },
  export: { limit: 5, windowSeconds: 3600 },
  account_delete: { limit: 5, windowSeconds: 3600 },
  push_test: { limit: 10, windowSeconds: 3600 },
  share: { limit: 20, windowSeconds: 3600 },
  prices: { limit: 40, windowSeconds: 86_400 },
  voice: { limit: 150, windowSeconds: 86_400 },
  barcode: { limit: 80, windowSeconds: 86_400 },
} as const;

export type RateLimitedAction = keyof typeof RATE_LIMITS;

export const RATE_LIMIT_MESSAGE = "Trop de demandes en peu de temps. Réessayez un peu plus tard.";

/** true si l'action est autorisée (et la compte) ; false si la limite est atteinte ou en cas d'erreur. */
export async function consumeRateLimit(action: RateLimitedAction): Promise<boolean> {
  const { limit, windowSeconds } = RATE_LIMITS[action];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("consume_rate_limit", {
    p_action: action,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  return !error && data === true;
}
