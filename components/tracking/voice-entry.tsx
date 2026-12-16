"use client";

import { saveEvent } from "@/app/(app)/suivi/actions";
import { VoiceCapture } from "@/components/voice/voice-capture";
import { initialFormState } from "@/lib/validation/form-state";
import { VOICE_EXAMPLES, type VoiceDraft, parseVoiceAll } from "@/lib/voice/parse";
import { EventIcon } from "./event-icon";

/** Enregistre une activité comprise, avec la même validation que le formulaire. */
async function saveDraft(babyId: string, draft: VoiceDraft, key: string): Promise<string | null> {
  const fd = new FormData();
  fd.set("type", draft.type);
  fd.set("baby_id", babyId);
  fd.set("client_id", key); // rejouer ne crée pas de doublon
  fd.set("started_at", draft.started_at);
  if (draft.ended_at) fd.set("ended_at", draft.ended_at);
  for (const [k, v] of Object.entries(draft.data)) fd.set(k, String(v).replace(".", ","));
  const result = await saveEvent(initialFormState, fd);
  if (result.status === "success") return null;
  return result.message ?? Object.values(result.fieldErrors ?? {})[0]?.[0] ?? "Non enregistrée.";
}

/** Saisie vocale des activités (Saisie rapide). */
export function VoiceEntry({ babyId, onDraft }: { babyId: string; onDraft: (draft: VoiceDraft) => void }) {
  return (
    <VoiceCapture
      buttonLabel="Dicter une activité"
      description="Dites une ou plusieurs activités, avec l'heure et la quantité."
      examples={VOICE_EXAMPLES}
      listLabel="Activités comprises"
      count={(n) => (n > 1 ? `${n} activités` : "1 activité")}
      savedMessage={(n) => (n > 1 ? `${n} activités enregistrées.` : "1 activité enregistrée.")}
      interpret={(text) => parseVoiceAll(text, new Date())}
      summary={(d) => d.summary}
      icon={(d) => <EventIcon type={d.type} />}
      save={(d, key) => saveDraft(babyId, d, key)}
      onEdit={onDraft}
    />
  );
}
