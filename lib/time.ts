/**
 * Dates et heures en heure de Paris, quel que soit le fuseau du serveur.
 * Une « clé de jour » est une chaîne AAAA-MM-JJ du calendrier parisien.
 */
export const TIME_ZONE = "Europe/Paris";
const MINUTE = 60_000;
export const DAY_MS = 24 * 60 * MINUTE;

const partsFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

function parisParts(date: Date) {
  const parts = Object.fromEntries(partsFormatter.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

/** Décalage de Paris par rapport à UTC à cet instant, en minutes (60 l'hiver, 120 l'été). */
export function parisOffsetMinutes(date: Date): number {
  const p = parisParts(date);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / MINUTE);
}

const pad = (n: number) => String(n).padStart(2, "0");

export function parisDayKey(date: Date): string {
  const p = parisParts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Valeur pour un champ <input type="datetime-local"> (heure de Paris). */
export function toParisInputValue(date: Date): string {
  const p = parisParts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

// Secondes et millisecondes tolérées (ignorées) : Safari sur iPhone les ajoute parfois (« 14:53:00 »).
const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::\d{2}(?:\.\d{1,3})?)?)?$/;

/** Convertit une heure locale de Paris (« 2026-12-11T14:30 », « 2026-12-11T14:30:00 » ou « 2026-12-11 ») en instant. */
export function parisLocalToDate(value: string): Date | null {
  const m = LOCAL_RE.exec(value);
  if (!m) return null;
  const [y, mo, d, h = "0", mi = "0"] = m.slice(1).map((v) => v ?? "0");
  const wall = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi));
  if (Number.isNaN(wall)) return null;
  // Deux passes : le décalage dépend de l'instant (changement d'heure).
  let instant = wall - parisOffsetMinutes(new Date(wall)) * MINUTE;
  instant = wall - parisOffsetMinutes(new Date(instant)) * MINUTE;
  const date = new Date(instant);
  // Refuse les dates impossibles (31 février…)
  const check = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d)));
  if (check.getUTCDate() !== Number(d)) return null;
  return date;
}

export function startOfParisDay(dayKey: string): Date {
  return parisLocalToDate(dayKey)!;
}

export function addDays(dayKey: string, days: number): string {
  const [y, m, d] = dayKey.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function isDayKey(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && parisLocalToDate(value) !== null;
}

const timeFormatter = new Intl.DateTimeFormat("fr-FR", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit" });
const dayFormatter = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
const shortDayFormatter = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", weekday: "short", day: "numeric" });
const dateFormatter = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" });

export const formatTime = (date: Date) => timeFormatter.format(date);

const keyToUtcNoon = (dayKey: string) => new Date(`${dayKey}T12:00:00Z`);
export const formatDayLong = (dayKey: string) => dayFormatter.format(keyToUtcNoon(dayKey));
export const formatDayShort = (dayKey: string) => shortDayFormatter.format(keyToUtcNoon(dayKey)).replace(".", "");
export const formatDate = (dayKey: string) => dateFormatter.format(keyToUtcNoon(dayKey));

/** « 45 min », « 1 h », « 1 h 05 », « 16 h 00 ». */
export function formatDuration(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  if (total < 60) return `${total} min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m === 0 ? `${h} h` : `${h} h ${pad(m)}`;
}

/** « à l'instant », « il y a 12 min », « il y a 2 h 05 », « il y a 3 j ». */
export function formatElapsed(from: Date, now: Date): string {
  const minutes = Math.floor((now.getTime() - from.getTime()) / MINUTE);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60 * 24) return `il y a ${formatDuration(minutes)}`;
  return `il y a ${Math.floor(minutes / (60 * 24))} j`;
}

/** Libellé relatif d'un jour : « aujourd'hui », « hier » ou la date longue. */
export function formatDayRelative(dayKey: string, todayKey: string): string {
  if (dayKey === todayKey) return "Aujourd'hui";
  if (dayKey === addDays(todayKey, -1)) return "Hier";
  const label = formatDayLong(dayKey);
  return label.charAt(0).toUpperCase() + label.slice(1);
}
