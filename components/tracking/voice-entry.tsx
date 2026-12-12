"use client";

import { useRef, useState, useTransition } from "react";
import { MicIcon, PencilIcon, SquareIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { saveEvent } from "@/app/(app)/suivi/actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { randomId } from "@/lib/random-id";
import { cn } from "@/lib/utils";
import { initialFormState } from "@/lib/validation/auth";
import { VOICE_EXAMPLES, type VoiceDraft, parseVoiceAll } from "@/lib/voice/parse";
import { EventIcon } from "./event-icon";

type Item = { key: string; draft: VoiceDraft; error?: string };

/** Enregistre une activité comprise, avec la même validation que le formulaire. */
async function saveDraft(babyId: string, item: Item): Promise<string | null> {
  const fd = new FormData();
  fd.set("type", item.draft.type);
  fd.set("baby_id", babyId);
  fd.set("client_id", item.key); // rejouer ne crée pas de doublon
  fd.set("started_at", item.draft.started_at);
  if (item.draft.ended_at) fd.set("ended_at", item.draft.ended_at);
  for (const [k, v] of Object.entries(item.draft.data)) fd.set(k, String(v).replace(".", ","));
  const result = await saveEvent(initialFormState, fd);
  if (result.status === "success") return null;
  return result.message ?? Object.values(result.fieldErrors ?? {})[0]?.[0] ?? "Non enregistrée.";
}

// Web Speech API (Chrome, Edge, Safari) : types minimaux, absents de lib.dom.
type SpeechResult = ArrayLike<{ transcript: string }> & { isFinal: boolean };
type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: { resultIndex: number; results: ArrayLike<SpeechResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined" || !window.isSecureContext) return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const ERRORS: Record<string, string> = {
  "not-allowed": "Micro refusé : autorisez le micro pour ce site, ou tapez la phrase.",
  "service-not-allowed": "Micro refusé : autorisez le micro pour ce site, ou tapez la phrase.",
  "no-speech": "Je n'ai rien entendu. Réessayez en parlant près du téléphone.",
  "audio-capture": "Aucun micro trouvé. Tapez la phrase.",
  network: "Dictée indisponible sans réseau. Tapez la phrase.",
};

/**
 * Saisie vocale : la phrase est dictée (reconnaissance vocale du navigateur)
 * ou tapée, puis interprétée par Baby 360 ; le formulaire pré-rempli s'ouvre
 * pour vérification. Rien n'est enregistré sans confirmation.
 */
export function VoiceEntry({ babyId, onDraft }: { babyId: string; onDraft: (draft: VoiceDraft) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [canDictate, setCanDictate] = useState(true);
  const [items, setItems] = useState<Item[] | null>(null);
  const [saving, startSaving] = useTransition();
  const recognition = useRef<Recognition | null>(null);

  function interpret(phrase: string) {
    const result = parseVoiceAll(phrase, new Date());
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    if (result.drafts.length === 1) {
      setOpen(false);
      onDraft(result.drafts[0]);
      return;
    }
    // Plusieurs activités : liste à vérifier avant de tout enregistrer
    setItems(result.drafts.map((draft) => ({ key: randomId(), draft })));
  }

  function complete(item: Item) {
    setOpen(false);
    onDraft(item.draft);
  }

  function saveAll(list: Item[]) {
    startSaving(async () => {
      const left: Item[] = [];
      for (const item of list) {
        const error = await saveDraft(babyId, item);
        if (error) left.push({ ...item, error });
      }
      const saved = list.length - left.length;
      if (saved) toast.success(saved === 1 ? "1 activité enregistrée." : `${saved} activités enregistrées.`);
      if (left.length) setItems(left);
      else {
        setItems(null);
        setOpen(false);
      }
    });
  }

  function listen() {
    const Ctor = recognitionCtor();
    if (!Ctor) {
      setCanDictate(false);
      return;
    }
    const rec = new Ctor();
    rec.lang = "fr-FR";
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    let heard = "";
    let failed = false;
    rec.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const r = event.results[i];
        if (r.isFinal) heard += r[0].transcript;
        else interim += r[0].transcript;
      }
      setText(`${heard}${interim}`.trim());
    };
    rec.onerror = (event) => {
      if (event.error === "aborted") return;
      failed = true;
      setMessage(ERRORS[event.error] ?? "La dictée a échoué. Tapez la phrase.");
    };
    rec.onend = () => {
      setListening(false);
      recognition.current = null;
      if (!failed && heard.trim()) interpret(heard.trim()); // fin de phrase : interprétation directe
    };
    recognition.current = rec;
    setText("");
    setMessage(null);
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
      setMessage("La dictée n'a pas démarré. Tapez la phrase.");
    }
  }

  function stop() {
    recognition.current?.stop();
  }

  function openDialog() {
    setText("");
    setMessage(null);
    setItems(null);
    const available = recognitionCtor() !== null;
    setCanDictate(available);
    setOpen(true);
    if (available) listen(); // un seul appui : on parle tout de suite
  }

  function close(next: boolean) {
    if (next) return;
    recognition.current?.abort();
    recognition.current = null;
    setListening(false);
    setOpen(false);
  }

  return (
    <>
      <Button type="button" variant="outline" size="lg" className="w-full" onClick={openDialog}>
        <MicIcon aria-hidden /> Dicter une activité
      </Button>
      <Dialog
        open={open}
        onOpenChange={close}
        title="Saisie vocale"
        description={items ? undefined : "Dites une ou plusieurs activités, avec l'heure et la quantité."}
      >
        {items ? (
          <div className="grid gap-4">
            <p className="rounded-xl bg-sage-soft px-3 py-2.5 text-sm" role="status">
              J&apos;ai compris {items.length > 1 ? `${items.length} activités` : "1 activité"}. Vérifiez, retirez ce qui ne va pas, puis enregistrez.
            </p>
            <ul className="grid gap-2" aria-label="Activités comprises">
              {items.map((item) => (
                <li key={item.key} className="flex items-center gap-3 rounded-2xl bg-muted/60 p-3">
                  <EventIcon type={item.draft.type} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{item.draft.summary}</p>
                    {item.error && (
                      <p className="text-xs font-medium text-destructive" role="alert">
                        {item.error}
                      </p>
                    )}
                  </div>
                  <Button type="button" variant="ghost" size="icon" onClick={() => complete(item)} aria-label={`Modifier : ${item.draft.summary}`}>
                    <PencilIcon />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={saving}
                    onClick={() => setItems((list) => (list && list.length > 1 ? list.filter((i) => i.key !== item.key) : null))}
                    aria-label={`Retirer : ${item.draft.summary}`}
                  >
                    <XIcon />
                  </Button>
                </li>
              ))}
            </ul>
            <Button type="button" size="lg" disabled={saving} onClick={() => saveAll(items)}>
              {saving ? "Enregistrement…" : items.length > 1 ? `Tout enregistrer (${items.length})` : "Enregistrer"}
            </Button>
            <Button type="button" variant="outline" disabled={saving} onClick={() => setItems(null)}>
              Corriger la phrase
            </Button>
          </div>
        ) : (
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            stop();
            interpret(text);
          }}
        >
          {canDictate ? (
            <div className="grid justify-items-center gap-2">
              <button
                type="button"
                onClick={listening ? stop : listen}
                aria-pressed={listening}
                className={cn(
                  "grid size-20 place-items-center rounded-full text-white shadow-lg outline-none transition focus-visible:ring-4 focus-visible:ring-ring/50",
                  listening ? "animate-pulse bg-destructive" : "bg-sage-strong hover:bg-sage-strong/90",
                )}
              >
                {listening ? <SquareIcon className="size-7" aria-hidden /> : <MicIcon className="size-8" aria-hidden />}
                <span className="sr-only">{listening ? "Arrêter l'écoute" : "Parler"}</span>
              </button>
              <p className="text-sm font-medium text-muted-foreground" role="status">
                {listening ? "J'écoute…" : "Appuyez pour parler"}
              </p>
            </div>
          ) : (
            <p className="rounded-xl bg-muted px-3 py-2.5 text-sm">
              La dictée n&apos;est pas disponible dans ce navigateur : tapez la phrase, ou utilisez le micro du clavier de votre téléphone.
            </p>
          )}

          <div className="grid gap-1.5">
            <label htmlFor="voice-text" className="text-sm font-medium">
              Phrase
            </label>
            <textarea
              id="voice-text"
              rows={2}
              maxLength={300}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={VOICE_EXAMPLES[0]}
              className="rounded-2xl border bg-white/80 px-3 py-2 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
            />
          </div>
          {message && (
            <p className="rounded-xl bg-warn-soft px-3 py-2.5 text-sm font-medium text-warn" role="alert">
              {message}
            </p>
          )}
          <Button type="submit" size="lg" disabled={!text.trim()}>
            Interpréter
          </Button>

          <div className="grid gap-1.5">
            <p className="text-xs font-medium text-muted-foreground">Exemples :</p>
            <div className="flex flex-wrap gap-1.5">
              {VOICE_EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => {
                    setText(example);
                    setMessage(null);
                  }}
                  className="rounded-full bg-muted px-2.5 py-1 text-xs hover:bg-muted/70"
                >
                  {example}
                </button>
              ))}
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            La transcription est faite par votre navigateur (parfois par son fournisseur, Google pour Chrome). Baby 360 interprète
            ensuite la phrase lui-même : rien n&apos;est enregistré avant votre confirmation.
          </p>
        </form>
        )}
      </Dialog>
    </>
  );
}
