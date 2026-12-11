/** Âge de bébé à partir de dates calendaires (AAAA-MM-JJ), sans effet de fuseau horaire. */

type YMD = { y: number; m: number; d: number };
const parse = (key: string): YMD => {
  const [y, m, d] = key.split("-").map(Number);
  return { y, m, d };
};
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const toUtc = ({ y, m, d }: YMD) => Date.UTC(y, m - 1, d);

export type Age = { totalDays: number; months: number; days: number; years: number };

export function computeAge(birthDate: string, todayKey: string): Age {
  const birth = parse(birthDate);
  const today = parse(todayKey);
  const totalDays = Math.round((toUtc(today) - toUtc(birth)) / 86_400_000);
  if (totalDays < 0) return { totalDays, months: 0, days: 0, years: 0 };

  let months = (today.y - birth.y) * 12 + (today.m - birth.m);
  // Jour anniversaire du mois (borné au dernier jour : né un 31 → le 30 avril compte)
  const anniversaryDay = Math.min(birth.d, daysInMonth(today.y, today.m));
  if (today.d < anniversaryDay) months -= 1;

  const anchorMonthIndex = birth.m - 1 + months;
  const anchorY = birth.y + Math.floor(anchorMonthIndex / 12);
  const anchorM = (anchorMonthIndex % 12) + 1;
  const anchor = { y: anchorY, m: anchorM, d: Math.min(birth.d, daysInMonth(anchorY, anchorM)) };
  const days = Math.round((toUtc(today) - toUtc(anchor)) / 86_400_000);

  return { totalDays, months, days, years: Math.floor(months / 12) };
}

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** « Né aujourd'hui », « 12 jours », « 2 mois et 13 jours », « 1 an et 2 mois ». */
export function formatAge(birthDate: string, todayKey: string): string {
  const age = computeAge(birthDate, todayKey);
  if (age.totalDays < 0) return "Pas encore né";
  if (age.totalDays === 0) return "Né aujourd'hui";
  if (age.months === 0) return plural(age.totalDays, "jour", "jours");
  if (age.months < 24) {
    const base = `${age.months} mois`;
    return age.days ? `${base} et ${plural(age.days, "jour", "jours")}` : base;
  }
  const rest = age.months % 12;
  const base = plural(age.years, "an", "ans");
  return rest ? `${base} et ${rest} mois` : base;
}
