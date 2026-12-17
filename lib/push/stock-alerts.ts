import { alertThreshold, formatQuantity, thresholdReached, unitFor } from "@/lib/stock";

/**
 * Alertes de stock bas (fonction pure, testée) : une notification par personne et
 * par réapprovisionnement, tant que le stock reste sous son seuil (seuil des
 * parents, sinon 10 % du stock après le dernier achat).
 */
export type StockAlertRow = {
  inventory_id: string;
  name: string;
  unit: string;
  remaining: number;
  alert_threshold: number | null;
  restock_level: number | null;
  restock_id: string;
  user_ids: string[] | null;
};

export type StockAlert = { key: string; userIds: string[]; message: { title: string; body: string; url: string; tag: string } };

export function stockAlerts(rows: readonly StockAlertRow[]): StockAlert[] {
  return rows.flatMap((r) => {
    const level = { remaining: Number(r.remaining), consumed_14d: 0, first_movement_at: null, alert_threshold: r.alert_threshold == null ? null : Number(r.alert_threshold), restock_level: r.restock_level == null ? null : Number(r.restock_level) };
    const t = alertThreshold(level);
    if (!t || !thresholdReached(level) || !r.user_ids?.length) return [];
    const left = Math.max(0, level.remaining);
    return [
      {
        key: `stock:${r.inventory_id}:${r.restock_id}`,
        userIds: r.user_ids,
        message: {
          title: left <= 0 ? `Stock épuisé : ${r.name}` : `Stock bas : ${r.name}`,
          body:
            left <= 0
              ? "Plus rien d'après l'application. Pensez à en racheter, ou recomptez."
              : `Il reste ${formatQuantity(Math.round(left * 10) / 10)} ${unitFor(left, r.unit)} (alerte à ${formatQuantity(t.value)}). Pensez à en racheter.`,
          url: "/stocks",
          tag: `stock-${r.inventory_id}`,
        },
      },
    ];
  });
}
