import type { Metadata } from "next";
import { BabySwitcher } from "@/components/baby/baby-switcher";
import { NoBabyCard } from "@/components/baby/no-baby-card";
import { AddRecordButton, RecordActions } from "@/components/health/health-forms";
import { HealthNotice } from "@/components/health/health-notice";
import { HealthVoiceEntry } from "@/components/health/health-voice";
import { HEALTH_TABS, SectionTabs } from "@/components/layout/section-tabs";
import { ReportSendButton, preloadReportContacts } from "@/components/email/report-send";
import { ReportForm } from "@/components/stats/report-form";
import { getAccess, getBabies, getCurrentBaby, requireArea } from "@/lib/auth/dal";
import { MEDICAL_KINDS, MEDICAL_STATUS, type MedicalKind } from "@/lib/health";
import { getMedicalRecords } from "@/lib/household/family-queries";
import { formatDate, parisDayKey } from "@/lib/time";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Santé" };

const STATUS_CLASS: Record<string, string> = {
  done: "bg-ok-soft text-ok",
  planned: "bg-sky text-[#2f5d86]",
  active: "bg-warn-soft text-warn",
  stopped: "bg-muted text-muted-foreground",
};

const EMPTY: Record<MedicalKind, string> = {
  vaccination: "Aucun vaccin noté.",
  medication: "Aucun traitement noté.",
  allergy: "Aucune allergie notée.",
  note: "Aucune note.",
};

export default async function HealthPage() {
  await requireArea("sante");
  const [babies, baby, { areas }] = await Promise.all([getBabies(), getCurrentBaby(), getAccess()]);
  preloadReportContacts(areas);
  const header = (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">Santé et documents</h1>
        <p className="text-sm text-muted-foreground">Vaccins, traitements, allergies et notes{baby ? ` de ${baby.first_name}` : ""}.</p>
      </div>
      {baby && (
        <div className="flex flex-wrap items-center gap-3">
          {/* Le rapport lit le suivi : affiché seulement avec ce droit (vérifié aussi par la route). */}
          {areas.has("suivi") && <ReportForm babyId={baby.id} idPrefix="sante" />}
          {areas.has("suivi") && <ReportSendButton babyId={baby.id} babyName={baby.first_name} />}
          <BabySwitcher babies={babies} currentId={baby.id} />
        </div>
      )}
    </div>
  );
  if (!baby) {
    return (
      <>
        {header}
        <SectionTabs label="Santé" current="/sante" tabs={HEALTH_TABS} />
        <NoBabyCard />
      </>
    );
  }
  const today = parisDayKey(new Date());
  const records = await getMedicalRecords(baby.id);

  return (
    <>
      {header}
      <SectionTabs label="Santé" current="/sante" tabs={HEALTH_TABS} />
      <HealthNotice />
      <div className="mb-4">
        <HealthVoiceEntry babyId={baby.id} today={today} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {(Object.keys(MEDICAL_KINDS) as MedicalKind[]).map((kind) => {
          const rows = records.filter((r) => r.kind === kind);
          return (
            <section key={kind} aria-labelledby={`rubrique-${kind}`} className="grid content-start gap-3 rounded-[28px] glass ring-1 ring-white/70 p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 id={`rubrique-${kind}`} className="text-lg font-bold">
                  {MEDICAL_KINDS[kind].label} <span className="text-base font-semibold text-muted-foreground">({rows.length})</span>
                </h2>
                <AddRecordButton kind={kind} babyId={baby.id} today={today} />
              </div>
              {rows.length === 0 ? (
                <p className="text-sm text-muted-foreground">{EMPTY[kind]}</p>
              ) : (
                <ul aria-label={MEDICAL_KINDS[kind].label} className="divide-y">
                  {rows.map((r) => (
                    <li key={r.id} className="flex items-start gap-2 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 font-medium">
                          {r.title}
                          {r.status && kind !== "allergy" && (
                            <span className={cn("rounded-md px-2 py-0.5 text-xs font-semibold", STATUS_CLASS[r.status])}>{MEDICAL_STATUS[r.status]}</span>
                          )}
                        </p>
                        {r.occurred_on && <p className="text-xs text-muted-foreground">{formatDate(r.occurred_on)}</p>}
                        {r.details && <p className="mt-1 text-sm whitespace-pre-line text-muted-foreground">{r.details}</p>}
                      </div>
                      <RecordActions record={r} babyId={baby.id} today={today} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
