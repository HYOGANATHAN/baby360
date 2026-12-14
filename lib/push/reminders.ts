/**
 * Rappels à envoyer maintenant (fonction pure, testable) :
 * - repas et change : 10 min avant l'heure prévue (même calcul que « Prochain
 *   repas » et « Prochain change » de l'accueil), puis 10 min après si rien n'a
 *   été noté entre-temps (une nouvelle saisie déplace l'heure prévue) ;
 * - médicament : 20 min avant chaque prise d'un traitement pas encore donnée.
 * Chaque rappel a une clé stable : il n'est envoyé qu'une fois par personne.
 */
import { computeAge } from "@/lib/baby/age";
import { type GivenDose, SLOT_LABELS, type Treatment, dosesOn, isSlot } from "@/lib/health/treatments";
import { formatTime, parisDayKey } from "@/lib/time";
import type { EventType } from "@/lib/tracking/events";
import { nextDiaper, nextFeed } from "@/lib/tracking/rhythm";

export const FEED_DIAPER_BEFORE_MIN = 10;
export const FEED_DIAPER_AFTER_MIN = 10;
export const MEDICATION_BEFORE_MIN = 20;
/** Tâche planifiée en retard : le rappel part encore pendant ce délai, puis il est abandonné (jamais de rappel périmé). */
export const GRACE_MIN = 15;

export type ReminderKind = "feed" | "diaper" | "medication";

export type TickBaby = {
  id: string;
  first_name: string;
  birth_date: string;
  feed_interval_min: number | null;
  diaper_interval_min: number | null;
  user_ids: string[] | null;
};
export type TickEvent = {
  baby_id: string;
  type: EventType;
  started_at: string;
  ended_at: string | null;
  treatment_id: string | null;
  slot: string | null;
  volume_ml?: number | null;
};
export type TickTreatment = Treatment & { baby_id: string };

export type DueReminder = {
  kind: ReminderKind;
  babyId: string;
  key: string;
  userIds: string[];
  message: { title: string; body: string; url: string; tag: string };
};

const MIN = 60_000;
const stamp = (d: Date) => d.toISOString().slice(0, 16);
/** `now` dans [début, début + délai de grâce[, sans dépasser `end`. */
const within = (now: Date, start: number, end = Infinity) => now.getTime() >= start && now.getTime() < Math.min(start + GRACE_MIN * MIN, end);

export function dueReminders({ babies, events, treatments, now }: { babies: TickBaby[]; events: TickEvent[]; treatments: TickTreatment[]; now: Date }): DueReminder[] {
  const out: DueReminder[] = [];
  const today = parisDayKey(now);

  for (const baby of babies) {
    const userIds = baby.user_ids ?? [];
    if (userIds.length === 0) continue;
    const name = baby.first_name;
    const mine = events
      .filter((e) => e.baby_id === baby.id)
      .map((e) => ({ type: e.type, started_at: e.started_at, ended_at: e.ended_at, data: e.volume_ml === undefined || e.volume_ml === null ? {} : { volume_ml: e.volume_ml } }));
    const ageDays = computeAge(baby.birth_date, today).totalDays;

    const rhythms = [
      { kind: "feed" as const, next: nextFeed(mine, ageDays, baby.feed_interval_min).next, what: "Repas", detail: "Biberon ou tétée prévu" },
      { kind: "diaper" as const, next: nextDiaper(mine, ageDays, baby.diaper_interval_min).next, what: "Change", detail: "Change prévu" },
    ];
    for (const { kind, next, what, detail } of rhythms) {
      if (!next) continue;
      const at = next.getTime();
      const time = formatTime(next);
      if (within(now, at - FEED_DIAPER_BEFORE_MIN * MIN, at)) {
        out.push({
          kind,
          babyId: baby.id,
          key: `${kind}-avant:${baby.id}:${stamp(next)}`,
          userIds,
          message: { title: `${what} de ${name} dans ${FEED_DIAPER_BEFORE_MIN} min`, body: `${detail} vers ${time}.`, url: "/tableau-de-bord", tag: `${kind}-${baby.id}` },
        });
      } else if (within(now, at + FEED_DIAPER_AFTER_MIN * MIN)) {
        out.push({
          kind,
          babyId: baby.id,
          key: `${kind}-apres:${baby.id}:${stamp(next)}`,
          userIds,
          message: {
            title: `${what} de ${name} : ${FEED_DIAPER_AFTER_MIN} min de retard`,
            body: `${detail} vers ${time}, rien n'est encore noté. Touchez pour l'enregistrer.`,
            url: "/tableau-de-bord",
            tag: `${kind}-${baby.id}`,
          },
        });
      }
    }

    const given: GivenDose[] = events
      .filter((e) => e.baby_id === baby.id && e.type === "medication" && e.treatment_id && isSlot(e.slot))
      .map((e) => ({ treatment_id: e.treatment_id!, slot: e.slot as GivenDose["slot"], started_at: e.started_at }));
    for (const t of treatments.filter((x) => x.baby_id === baby.id)) {
      for (const dose of dosesOn(t, today, given)) {
        if (dose.given || !within(now, dose.at.getTime() - MEDICATION_BEFORE_MIN * MIN, dose.at.getTime())) continue;
        out.push({
          kind: "medication",
          babyId: baby.id,
          key: `med:${t.id}:${today}:${dose.slot}`,
          userIds,
          message: {
            title: `${t.name} dans ${MEDICATION_BEFORE_MIN} min`,
            body: `Prise du ${SLOT_LABELS[dose.slot].toLowerCase()} de ${name} à ${formatTime(dose.at)}${t.dose ? ` (${t.dose})` : ""}.`,
            url: "/tableau-de-bord",
            tag: `med-${t.id}-${dose.slot}`,
          },
        });
      }
    }
  }
  return out;
}
