"use client";

import { useState } from "react";
import { NotebookPenIcon, PillIcon, ShieldAlertIcon, SyringeIcon } from "lucide-react";
import { saveMedicalRecord } from "@/app/(app)/sante/actions";
import { Dialog } from "@/components/ui/dialog";
import { VoiceCapture } from "@/components/voice/voice-capture";
import { MEDICAL_KINDS, type MedicalKind } from "@/lib/health";
import { cn } from "@/lib/utils";
import { initialFormState } from "@/lib/validation/form-state";
import { HEALTH_VOICE_EXAMPLES, type HealthDraft, parseHealthVoice } from "@/lib/voice/health";
import { RecordForm } from "./health-forms";

const ICONS: Record<MedicalKind, { icon: typeof PillIcon; tone: string }> = {
  vaccination: { icon: SyringeIcon, tone: "bg-sky text-[#2f5d86]" },
  medication: { icon: PillIcon, tone: "bg-lavender text-[#5b4b8a]" },
  allergy: { icon: ShieldAlertIcon, tone: "bg-warn-soft text-warn" },
  note: { icon: NotebookPenIcon, tone: "bg-sage-soft text-sage-strong" },
};

function KindIcon({ kind }: { kind: MedicalKind }) {
  const { icon: Icon, tone } = ICONS[kind];
  return (
    <span className={cn("grid size-10 shrink-0 place-items-center rounded-2xl", tone)} aria-hidden>
      <Icon className="size-5" />
    </span>
  );
}

async function saveDraft(babyId: string, draft: HealthDraft): Promise<string | null> {
  const fd = new FormData();
  fd.set("baby_id", babyId);
  fd.set("kind", draft.kind);
  fd.set("title", draft.title);
  fd.set("occurred_on", draft.occurred_on);
  if (draft.details) fd.set("details", draft.details);
  if (draft.status) fd.set("status", draft.status);
  const result = await saveMedicalRecord(initialFormState, fd);
  if (result.status === "success") return null;
  return result.message ?? Object.values(result.fieldErrors ?? {})[0]?.[0] ?? "Non enregistrée.";
}

/** Saisie vocale du dossier de santé : vaccins, traitements, allergies, notes. */
export function HealthVoiceEntry({ babyId, today }: { babyId: string; today: string }) {
  const [editing, setEditing] = useState<HealthDraft | null>(null);
  return (
    <>
      <VoiceCapture
        buttonLabel="Dicter une fiche santé"
        description="Dites un vaccin, un traitement, une allergie ou une note, avec la date."
        examples={HEALTH_VOICE_EXAMPLES}
        listLabel="Fiches comprises"
        count={(n) => (n > 1 ? `${n} fiches` : "1 fiche")}
        savedMessage={(n) => (n > 1 ? `${n} fiches ajoutées au dossier.` : "1 fiche ajoutée au dossier.")}
        interpret={(text) => parseHealthVoice(text, new Date())}
        summary={(d) => d.summary}
        icon={(d) => <KindIcon kind={d.kind} />}
        save={(d) => saveDraft(babyId, d)}
        onEdit={setEditing}
      />
      <Dialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={editing ? `Ajouter : ${MEDICAL_KINDS[editing.kind].one.toLowerCase()}` : ""}
      >
        {editing && (
          <div className="grid gap-4">
            <p className="rounded-xl bg-sage-soft px-3 py-2.5 text-sm" role="status">
              J&apos;ai compris : <strong>{editing.summary}</strong>. Vérifiez, complétez si besoin, puis ajoutez.
            </p>
            <RecordForm key={editing.summary} kind={editing.kind} babyId={babyId} prefill={editing} today={today} onDone={() => setEditing(null)} />
          </div>
        )}
      </Dialog>
    </>
  );
}
