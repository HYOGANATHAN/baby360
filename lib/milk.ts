import { formatDate, formatDayRelative, formatTime, parisDayKey } from "@/lib/time";

/**
 * Stock de lait maternel. Durées de conservation : repères indicatifs
 * couramment donnés en France (lait tiré, contenant propre et fermé) ;
 * à confirmer auprès de la sage-femme ou de la PMI.
 */
export const MILK_STORAGE = {
  fridge: { label: "Réfrigérateur", hint: "4 °C au plus, au fond", hours: 48, tone: "bg-sky" },
  freezer: { label: "Congélateur", hint: "−18 °C", hours: 24 * 30 * 4, tone: "bg-lavender" },
  room: { label: "Température ambiante", hint: "20 °C au plus", hours: 4, tone: "bg-sand" },
} as const;

export type MilkStorage = keyof typeof MILK_STORAGE;
export const isMilkStorage = (v: unknown): v is MilkStorage => typeof v === "string" && v in MILK_STORAGE;

/** Date limite indicative selon le lieu de conservation. */
export function consumeBefore(pumpedAt: Date, storage: MilkStorage): Date {
  return new Date(pumpedAt.getTime() + MILK_STORAGE[storage].hours * 3_600_000);
}

export type MilkStatus = "ok" | "soon" | "expired";

/** « soon » : moins d'un quart de la durée restante (ou moins de 12 h au réfrigérateur). */
export function milkStatus(pumpedAt: Date, storage: MilkStorage, now: Date): MilkStatus {
  const limit = consumeBefore(pumpedAt, storage).getTime();
  if (now.getTime() >= limit) return "expired";
  const window = MILK_STORAGE[storage].hours * 3_600_000;
  return limit - now.getTime() <= Math.max(window / 4, storage === "fridge" ? 12 * 3_600_000 : 0) ? "soon" : "ok";
}

export const MILK_STATUS_LABEL: Record<MilkStatus, string> = {
  ok: "Bon",
  soon: "À utiliser en priorité",
  expired: "Délai dépassé",
};

export function consumeBeforeLabel(pumpedAt: Date, storage: MilkStorage, now: Date): string {
  const limit = consumeBefore(pumpedAt, storage);
  const dayKey = parisDayKey(limit);
  const todayKey = parisDayKey(now);
  if (storage === "freezer") return `avant le ${formatDate(dayKey)}`;
  return `avant ${formatDayRelative(dayKey, todayKey).toLowerCase()} à ${formatTime(limit)}`;
}

export function formatMl(ml: number): string {
  if (ml >= 1000) return `${(ml / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} L`;
  return `${ml} ml`;
}

/** Totaux par lieu ; les contenants vides sont ignorés. */
export function summarizeMilk(levels: { storage: string; remaining_ml: number }[]) {
  const byStorage: Record<MilkStorage, { ml: number; count: number }> = {
    fridge: { ml: 0, count: 0 },
    freezer: { ml: 0, count: 0 },
    room: { ml: 0, count: 0 },
  };
  for (const l of levels) {
    if (!isMilkStorage(l.storage) || l.remaining_ml <= 0) continue;
    byStorage[l.storage].ml += l.remaining_ml;
    byStorage[l.storage].count += 1;
  }
  const total = byStorage.fridge.ml + byStorage.freezer.ml + byStorage.room.ml;
  return { byStorage, total };
}
