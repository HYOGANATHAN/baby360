import type { Metadata } from "next";
import Link from "next/link";
import { BellIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { type Appointment, AppointmentChip, NewAppointmentButton, NewReminderButton, ReminderDoneButton } from "@/components/calendar/calendar-forms";
import { RealtimeRefresh } from "@/components/tracking/realtime-refresh";
import { getAppContext, getBabies, requireArea } from "@/lib/auth/dal";
import { addMonths, formatMonth, isMonthKey, monthOf } from "@/lib/budget";
import { REMINDER_PRESETS, groupByParisDay, monthGrid } from "@/lib/calendar";
import { type AppointmentRow, getAppointmentsBetween, getDueReminders } from "@/lib/household/family-queries";
import { addDays, formatDayLong, formatTime, parisDayKey, startOfParisDay, toParisInputValue } from "@/lib/time";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Calendrier" };

const WEEKDAYS = ["Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam.", "Dim."];
const WEEKDAYS_LONG = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

function toAppointment(a: AppointmentRow): Appointment {
  const start = new Date(a.starts_at);
  const pending = a.reminders.find((r) => !r.done_at);
  const minutes = pending ? Math.round((start.getTime() - new Date(pending.remind_at).getTime()) / 60_000) : null;
  const preset = minutes !== null && String(minutes) in REMINDER_PRESETS ? String(minutes) : "";
  return {
    id: a.id,
    title: a.title,
    kind: a.kind,
    baby_id: a.baby_id,
    starts_at: a.starts_at,
    ends_at: a.ends_at,
    location: a.location,
    notes: a.notes,
    reminderPreset: preset,
    time: formatTime(start),
  };
}

export default async function CalendarPage({ searchParams }: PageProps<"/calendrier">) {
  await requireArea("calendrier");
  const [{ household }, babies, params] = await Promise.all([getAppContext(), getBabies(), searchParams]);
  const now = new Date();
  const today = parisDayKey(now);
  const month = isMonthKey(params.mois) ? params.mois : monthOf(today);
  const weeks = monthGrid(month);
  const from = startOfParisDay(weeks[0][0]);
  const to = startOfParisDay(addDays(weeks.at(-1)!.at(-1)!, 1));
  const [rows, reminders] = await Promise.all([getAppointmentsBetween(household.id, from, to), getDueReminders(household.id, now)]);
  const appointments = rows.map(toAppointment);
  const byDay = groupByParisDay(appointments, (a) => a.starts_at);
  const monthDays = [...byDay.keys()].filter((d) => d.slice(0, 7) === month).sort();
  const babyList = babies.map((b) => ({ id: b.id, first_name: b.first_name }));
  // Proposition par défaut : demain 10 h (ou le 1er du mois affiché s'il est futur)
  const defaultDay = month > monthOf(today) ? `${month}-01` : addDays(today, 1);
  const defaultStart = `${defaultDay}T10:00`;
  const label = formatMonth(month);

  return (
    <>
      <RealtimeRefresh householdId={household.id} tables={["appointments", "reminders"]} />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">Calendrier</h1>
          <p className="text-sm text-muted-foreground">Rendez-vous et rappels partagés entre les parents.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <NewReminderButton defaultAt={toParisInputValue(new Date(now.getTime() + 86_400_000)).slice(0, 11) + "09:00"} />
          <NewAppointmentButton babies={babyList} defaultStart={defaultStart} />
        </div>
      </div>

      {reminders.length > 0 && (
        <section aria-labelledby="rappels" className="mb-5 grid gap-2 rounded-2xl border bg-sand/60 p-4">
          <h2 id="rappels" className="flex items-center gap-2 font-bold">
            <BellIcon className="size-4" aria-hidden /> Rappels
          </h2>
          <ul className="grid gap-2">
            {reminders.map((r) => {
              const at = new Date(r.remind_at);
              const late = at < now;
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-card px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{r.title}</p>
                    <p className={cn("text-xs", late ? "font-semibold text-low" : "text-muted-foreground")}>
                      {late ? "Échu · " : ""}
                      {formatDayLong(parisDayKey(at))} à {formatTime(at)}
                      {r.appointment && ` · rendez-vous ${formatDayLong(parisDayKey(new Date(r.appointment.starts_at)))} à ${formatTime(new Date(r.appointment.starts_at))}`}
                    </p>
                  </div>
                  <ReminderDoneButton id={r.id} title={r.title} />
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <nav aria-label="Mois" className="mb-4 flex items-center gap-2">
        <Link
          href={`/calendrier?mois=${addMonths(month, -1)}`}
          className="grid size-11 place-items-center rounded-full border bg-white/80 hover:bg-muted"
          aria-label={`Mois précédent : ${formatMonth(addMonths(month, -1))}`}
        >
          <ChevronLeftIcon className="size-5" aria-hidden />
        </Link>
        <h2 className="min-w-40 text-center text-lg font-bold first-letter:uppercase" aria-live="polite">
          {label}
        </h2>
        <Link
          href={`/calendrier?mois=${addMonths(month, 1)}`}
          className="grid size-11 place-items-center rounded-full border bg-white/80 hover:bg-muted"
          aria-label={`Mois suivant : ${formatMonth(addMonths(month, 1))}`}
        >
          <ChevronRightIcon className="size-5" aria-hidden />
        </Link>
        {month !== monthOf(today) && (
          <Link href="/calendrier" className="ml-2 inline-flex min-h-11 items-center rounded-full border bg-white/80 px-3 text-sm font-semibold hover:bg-muted">
            Aujourd&apos;hui
          </Link>
        )}
      </nav>

      {/* Grille du mois (écrans larges) */}
      <table className="hidden w-full table-fixed border-separate border-spacing-1 md:table">
        <caption className="sr-only">Rendez-vous de {label}</caption>
        <thead>
          <tr>
            {WEEKDAYS.map((d, i) => (
              <th key={d} scope="col" className="pb-1 text-xs font-semibold text-muted-foreground">
                <abbr title={WEEKDAYS_LONG[i]} className="no-underline">
                  {d}
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]}>
              {week.map((day) => {
                const items = byDay.get(day) ?? [];
                const outside = day.slice(0, 7) !== month;
                return (
                  <td
                    key={day}
                    className={cn("relative h-24 overflow-hidden rounded-2xl border p-1 align-top", outside ? "bg-muted/40" : "bg-card", day === today && "border-sage-strong ring-1 ring-sage-strong")}
                    aria-current={day === today ? "date" : undefined}
                  >
                    <span className={cn("relative block px-1 text-xs font-semibold", outside && "text-muted-foreground", day === today && "text-sage-strong")}>
                      {Number(day.slice(8))}
                      <span className="sr-only"> {formatDayLong(day)}</span>
                    </span>
                    <div className="mt-1 grid gap-1">
                      {items.slice(0, 3).map((a) => (
                        <AppointmentChip key={a.id} appointment={a} babies={babyList} compact />
                      ))}
                      {items.length > 3 && <span className="px-1 text-[11px] text-muted-foreground">+ {items.length - 3} autre(s)</span>}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      {/* Liste du mois (mobile) */}
      <div className="md:hidden">
        {monthDays.length === 0 ? (
          <p className="rounded-[28px] glass ring-1 ring-white/70 p-6 text-sm text-muted-foreground">Aucun rendez-vous en {label}.</p>
        ) : (
          <ol aria-label={`Rendez-vous de ${label}`} className="grid gap-4">
            {monthDays.map((day) => (
              <li key={day}>
                <h3 className={cn("mb-1.5 text-sm font-semibold first-letter:uppercase", day === today && "text-sage-strong")}>
                  {formatDayLong(day)}
                  {day === today && " · aujourd'hui"}
                </h3>
                <div className="grid gap-1.5">
                  {byDay.get(day)!.map((a) => (
                    <AppointmentChip key={a.id} appointment={a} babies={babyList} />
                  ))}
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
      {monthDays.length === 0 && <p className="mt-3 hidden text-sm text-muted-foreground md:block">Aucun rendez-vous en {label}.</p>}
    </>
  );
}
