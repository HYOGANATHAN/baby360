"use client";

import { type ReactNode, useEffect, useId, useRef, useState, useTransition } from "react";
import { MicIcon, PencilIcon, SquareIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { randomId } from "@/lib/random-id";
import { RecorderFailure, type Recording, canRecord, startRecording } from "@/lib/voice/recorder";
import { mergeTranscript } from "@/lib/voice/transcript";
import { cn } from "@/lib/utils";

type Item<D> = { key: string; draft: D; error?: string };

export type VoiceInterpretation<D> = { ok: true; drafts: D[] } | { ok: false; message: string };

export type VoiceCaptureProps<D> = {
  /** Texte du bouton qui ouvre la dictée (« Dicter une activité »). */
  buttonLabel: string;
  description: string;
  examples: readonly string[];
  /** Nom accessible de la liste (« Activités comprises »). */
  listLabel: string;
  /** « 3 activités », « 1 fiche »… */
  count: (n: number) => string;
  /** « 3 activités enregistrées. » */
  savedMessage: (n: number) => string;
  interpret: (text: string) => VoiceInterpretation<D>;
  summary: (draft: D) => string;
  icon: (draft: D) => ReactNode;
  /** Enregistre ; renvoie un message d'erreur ou null. key : identifiant stable (rejeu sans doublon). */
  save: (draft: D, key: string) => Promise<string | null>;
  /** Formulaire habituel pré-rempli (une seule chose comprise, ou crayon d'une ligne). */
  onEdit: (draft: D) => void;
};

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
  "not-allowed": "Micro refusé : autorisez le micro pour ce site (réglages du navigateur), ou tapez la phrase.",
  // iPhone : Siri et Dictée désactivés, ou dictée refusée dans l'application installée
  "service-not-allowed":
    "La dictée n'est pas permise ici. Sur iPhone : Réglages › Siri, et Réglages › Général › Clavier › Dictée. Sinon, utilisez le micro du clavier.",
  "language-not-supported": "La dictée en français n'est pas disponible sur cet appareil. Utilisez le micro du clavier.",
  "no-speech": "Je n'ai rien entendu. Appuyez sur le micro et parlez près du téléphone.",
  "audio-capture": "Aucun micro trouvé. Tapez la phrase.",
  network: "Dictée indisponible sans réseau. Tapez la phrase.",
};

/** Fin de phrase : silence après la dernière parole entendue. */
const SILENCE_MS = 1_800;
/** Écoute la plus longue (plusieurs activités d'une traite). */
const MAX_LISTEN_MS = 30_000;
/** Rien dit après l'appui : l'enregistrement s'arrête. */
const NO_SPEECH_MS = 8_000;

const CLOUD_FAILED = "La transcription a échoué. Appuyez à nouveau sur le micro, ou tapez la phrase.";

/** Transcription par Mistral active sur le serveur ? (demandé une fois par page) */
let cloudCheck: Promise<boolean> | null = null;
function cloudTranscription(): Promise<boolean> {
  cloudCheck ??= fetch("/voix/transcription", { cache: "no-store" })
    .then((res) => (res.ok ? res.json() : { enabled: false }))
    .then((data: { enabled?: unknown }) => data.enabled === true)
    .catch(() => {
      cloudCheck = null; // réseau absent : on redemandera
      return false;
    });
  return cloudCheck;
}

/**
 * Saisie vocale commune (suivi, santé) : la phrase est dictée (reconnaissance vocale
 * du navigateur) ou tapée, puis interprétée par Baby 360. Une seule chose comprise :
 * le formulaire habituel s'ouvre pré-rempli ; plusieurs : liste à vérifier, puis
 * « Tout enregistrer ». Rien n'est enregistré sans confirmation.
 */
export function VoiceCapture<D>({ buttonLabel, description, examples, listLabel, count, savedMessage, interpret: read, summary, icon, save, onEdit }: VoiceCaptureProps<D>) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [canDictate, setCanDictate] = useState(true);
  const [items, setItems] = useState<Item<D>[] | null>(null);
  const [saving, startSaving] = useTransition();
  /** Transcription par Mistral (enregistrement de la voix) ; sinon reconnaissance du navigateur. */
  const [cloud, setCloud] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [level, setLevel] = useState(0);
  const recognition = useRef<Recognition | null>(null);
  const recording = useRef<Recording | null>(null);
  const request = useRef<AbortController | null>(null);
  /** Numéro de l'écoute en cours : une écoute annulée n'interprète rien. */
  const session = useRef(0);

  useEffect(() => {
    let live = true;
    void cloudTranscription().then((enabled) => live && setCloud(enabled && canRecord()));
    return () => {
      live = false;
    };
  }, []);

  const cloudReady = () => cloud && canRecord();
  const textId = useId();

  function interpret(phrase: string) {
    const result = read(phrase);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    if (result.drafts.length === 1) {
      setOpen(false);
      onEdit(result.drafts[0]);
      return;
    }
    // Plusieurs : liste à vérifier avant de tout enregistrer
    setItems(result.drafts.map((draft) => ({ key: randomId(), draft })));
  }

  function complete(item: Item<D>) {
    setOpen(false);
    onEdit(item.draft);
  }

  function saveAll(list: Item<D>[]) {
    startSaving(async () => {
      const left: Item<D>[] = [];
      for (const item of list) {
        const error = await save(item.draft, item.key);
        if (error) left.push({ ...item, error });
      }
      const saved = list.length - left.length;
      if (saved) toast.success(savedMessage(saved));
      if (left.length) setItems(left);
      else {
        setItems(null);
        setOpen(false);
      }
    });
  }

  // Écoute continue : la phrase n'est plus coupée à la première hésitation ; elle se termine après
  // un court silence, sur « Arrêter », ou au bout de 30 s. Le texte est reconstruit à chaque résultat
  // (Android renvoie des morceaux répétés ou cumulés), puis interprété.
  function listen() {
    if (cloudReady()) {
      void record();
      return;
    }
    const Ctor = recognitionCtor();
    if (!Ctor) {
      setCanDictate(false);
      return;
    }
    cancelListening(); // ancienne écoute éventuelle, sans l'interpréter
    const rec = new Ctor();
    rec.lang = "fr-FR";
    rec.interimResults = true;
    rec.continuous = true;
    rec.maxAlternatives = 1;
    let heard = "";
    let failed = false;
    let silence: ReturnType<typeof setTimeout> | undefined;
    const limit = setTimeout(() => rec.stop(), MAX_LISTEN_MS);
    rec.onresult = (event) => {
      const chunks = Array.from(event.results, (res) => ({ transcript: res[0]?.transcript ?? "", isFinal: res.isFinal }));
      const { text } = mergeTranscript(chunks);
      heard = text;
      setText(text);
      clearTimeout(silence);
      if (text) silence = setTimeout(() => rec.stop(), SILENCE_MS);
    };
    rec.onerror = (event) => {
      if (event.error === "aborted") return;
      // « Rien entendu » après quelques mots : la phrase est gardée.
      if (event.error === "no-speech" && heard) return;
      failed = true;
      setMessage(ERRORS[event.error] ?? "La dictée a échoué. Tapez la phrase, ou utilisez le micro du clavier.");
    };
    rec.onend = () => {
      clearTimeout(silence);
      clearTimeout(limit);
      if (recognition.current === rec) recognition.current = null;
      setListening(false);
      // Le dernier texte entendu compte, même provisoire (Safari ne marque pas toujours la fin).
      if (!failed && heard) interpret(heard);
    };
    recognition.current = rec;
    setText("");
    setMessage(null);
    setListening(true);
    try {
      rec.start();
    } catch {
      clearTimeout(limit);
      recognition.current = null;
      setListening(false);
      setMessage("La dictée n'a pas démarré. Appuyez à nouveau sur le micro, ou tapez la phrase.");
    }
  }

  // Dictée par Mistral : la voix est enregistrée jusqu'à un court silence (ou « Arrêter », ou 30 s),
  // puis envoyée au serveur, qui la fait transcrire et renvoie le texte, interprété ici.
  async function record() {
    cancelListening();
    const id = session.current;
    setText("");
    setMessage(null);
    setListening(true);
    let rec: Recording;
    try {
      rec = await startRecording({ silenceMs: SILENCE_MS, maxMs: MAX_LISTEN_MS, noSpeechMs: NO_SPEECH_MS, onLevel: setLevel });
    } catch (error) {
      if (id !== session.current) return;
      setListening(false);
      const code = error instanceof RecorderFailure ? error.code : "unsupported";
      if (code === "unsupported") {
        setCloud(false); // enregistrement impossible ici : dictée du navigateur au prochain appui
        setMessage("Le micro n'a pas démarré. Appuyez à nouveau sur le micro, ou tapez la phrase.");
      } else setMessage(ERRORS[code]);
      return;
    }
    if (id !== session.current) {
      rec.cancel(); // fenêtre fermée pendant la demande d'accès au micro
      return;
    }
    recording.current = rec;
    const result = await rec.done;
    if (recording.current === rec) recording.current = null;
    if (id !== session.current) return;
    setListening(false);
    setLevel(0);
    if (!result.ok) {
      if (result.reason === "no-speech") setMessage(ERRORS["no-speech"]);
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setTranscribing(true);
    try {
      const res = await fetch("/voix/transcription", {
        method: "POST",
        headers: { "Content-Type": "audio/wav" },
        body: result.wav,
        signal: controller.signal,
      });
      const data = (await res.json().catch(() => ({}))) as { text?: unknown; error?: unknown };
      if (id !== session.current) return;
      if (!res.ok) {
        if (res.status === 503) setCloud(false); // service coupé : dictée du navigateur au prochain appui
        setMessage(res.status === 429 && typeof data.error === "string" ? data.error : CLOUD_FAILED);
        return;
      }
      const heard = typeof data.text === "string" ? data.text.trim() : "";
      if (!heard) {
        setMessage(ERRORS["no-speech"]);
        return;
      }
      setText(heard);
      interpret(heard);
    } catch {
      if (controller.signal.aborted) return;
      setMessage("Transcription impossible sans réseau. Tapez la phrase.");
    } finally {
      if (request.current === controller) {
        request.current = null;
        setTranscribing(false);
      }
    }
  }

  /** Coupe l'écoute sans interpréter ce qui a été entendu (fermeture, phrase tapée puis « Interpréter »). */
  function cancelListening() {
    session.current++;
    const rec = recognition.current;
    recognition.current = null;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      rec.abort();
    }
    recording.current?.cancel();
    recording.current = null;
    request.current?.abort();
    request.current = null;
    setListening(false);
    setTranscribing(false);
    setLevel(0);
  }

  // Écoute coupée si le composant disparaît (changement de page).
  useEffect(
    () => () => {
      session.current++;
      const rec = recognition.current;
      if (rec) {
        rec.onend = null;
        rec.abort();
      }
      recording.current?.cancel();
      request.current?.abort();
    },
    [],
  );

  function stop() {
    if (recording.current) recording.current.stop();
    else recognition.current?.stop();
  }

  function openDialog() {
    setText("");
    setMessage(null);
    setItems(null);
    const available = cloudReady() || recognitionCtor() !== null;
    setCanDictate(available);
    setOpen(true);
    if (available) listen(); // un seul appui : on parle tout de suite
  }

  function close(next: boolean) {
    if (next) return;
    cancelListening();
    setOpen(false);
  }

  return (
    <>
      <Button type="button" variant="outline" size="lg" className="w-full" onClick={openDialog}>
        <MicIcon aria-hidden /> {buttonLabel}
      </Button>
      <Dialog
        open={open}
        onOpenChange={close}
        title="Saisie vocale"
        description={items ? undefined : description}
      >
        {items ? (
          <div className="grid gap-4">
            <p className="rounded-xl bg-sage-soft px-3 py-2.5 text-sm" role="status">
              J&apos;ai compris {count(items.length)}. Vérifiez, retirez ce qui ne va pas, puis enregistrez.
            </p>
            <ul className="grid gap-2" aria-label={listLabel}>
              {items.map((item) => (
                <li key={item.key} className="flex items-center gap-3 rounded-2xl bg-muted/60 p-3">
                  {icon(item.draft)}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{summary(item.draft)}</p>
                    {item.error && (
                      <p className="text-xs font-medium text-destructive" role="alert">
                        {item.error}
                      </p>
                    )}
                  </div>
                  <Button type="button" variant="ghost" size="icon" onClick={() => complete(item)} aria-label={`Modifier : ${summary(item.draft)}`}>
                    <PencilIcon />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={saving}
                    onClick={() => setItems((list) => (list && list.length > 1 ? list.filter((i) => i.key !== item.key) : null))}
                    aria-label={`Retirer : ${summary(item.draft)}`}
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
            cancelListening();
            interpret(text);
          }}
        >
          {canDictate ? (
            <div className="grid justify-items-center gap-2">
              <button
                type="button"
                onClick={listening ? stop : listen}
                disabled={transcribing}
                aria-pressed={listening}
                className={cn(
                  "grid size-20 place-items-center rounded-full text-white shadow-lg outline-none transition focus-visible:ring-4 focus-visible:ring-ring/50 disabled:opacity-60",
                  listening ? "bg-destructive" : "bg-sage-strong hover:bg-sage-strong/90",
                  listening && !level && "animate-pulse",
                )}
                // Le halo suit la voix (enregistrement par Baby 360)
                style={level ? { boxShadow: `0 0 0 ${Math.round(Math.min(18, 4 + level * 260))}px color-mix(in oklab, var(--destructive) 22%, transparent)` } : undefined}
              >
                {listening ? <SquareIcon className="size-7" aria-hidden /> : <MicIcon className="size-8" aria-hidden />}
                <span className="sr-only">{listening ? "Arrêter l'écoute" : "Parler"}</span>
              </button>
              <p className="text-sm font-medium text-muted-foreground" role="status">
                {transcribing ? "Transcription…" : listening ? "J'écoute… (je m'arrête quand vous vous taisez)" : "Appuyez pour parler"}
              </p>
            </div>
          ) : (
            <p className="rounded-xl bg-muted px-3 py-2.5 text-sm">
              La dictée n&apos;est pas disponible dans ce navigateur : tapez la phrase, ou utilisez le micro du clavier de votre téléphone.
            </p>
          )}

          <div className="grid gap-1.5">
            <label htmlFor={textId} className="text-sm font-medium">
              Phrase
            </label>
            <textarea
              id={textId}
              rows={2}
              maxLength={300}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={examples[0]}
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
              {examples.map((example) => (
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
            {cloud
              ? "La voix est transcrite par Mistral AI (serveurs en Europe), sans votre nom ; Baby 360 ne garde ni l'audio ni le texte."
              : "La transcription est faite par votre navigateur (parfois par son fournisseur, Google pour Chrome)."}{" "}
            Baby 360 interprète ensuite la phrase lui-même : rien n&apos;est enregistré avant votre confirmation.
          </p>
        </form>
        )}
      </Dialog>
    </>
  );
}
