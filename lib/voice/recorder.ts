import { SPEECH_RATE, createSilenceDetector, downsample, encodeWav, rms } from "@/lib/voice/audio";

/**
 * Enregistrement de la voix dans le navigateur (Web Audio), arrêté seul en fin de
 * phrase. Le résultat est un WAV 16 kHz mono, envoyé ensuite à la transcription.
 */
export type RecordingResult = { ok: true; wav: Blob } | { ok: false; reason: "no-speech" | "cancelled" };

export type Recording = {
  /** Arrête et garde ce qui a été dit. */
  stop(): void;
  /** Arrête sans rien garder. */
  cancel(): void;
  done: Promise<RecordingResult>;
};

export type RecorderError = "not-allowed" | "audio-capture" | "unsupported";

/** Micro refusé, absent ou inutilisable. */
export class RecorderFailure extends Error {
  constructor(readonly code: RecorderError) {
    super(code);
  }
}

export function canRecord(): boolean {
  if (typeof window === "undefined" || !window.isSecureContext) return false;
  const w = window as unknown as { AudioContext?: unknown; webkitAudioContext?: unknown };
  return typeof navigator.mediaDevices?.getUserMedia === "function" && Boolean(w.AudioContext || w.webkitAudioContext);
}

/**
 * À appeler dans le geste de l'utilisateur (appui sur le micro) : Safari ne démarre
 * l'audio que dans ce cas. Lève une RecorderFailure si le micro est refusé ou absent.
 */
export async function startRecording({
  silenceMs,
  maxMs,
  noSpeechMs,
  onLevel,
}: {
  silenceMs: number;
  maxMs: number;
  noSpeechMs: number;
  onLevel?: (level: number) => void;
}): Promise<Recording> {
  const Ctor = (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext) as typeof AudioContext;
  // Créé et relancé tout de suite, avant toute attente (geste de l'utilisateur).
  const context = new Ctor();
  void context.resume();

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch (error) {
    void context.close();
    const name = (error as { name?: string })?.name;
    throw new RecorderFailure(
      name === "NotAllowedError" || name === "SecurityError" ? "not-allowed" : name === "NotFoundError" || name === "OverconstrainedError" ? "audio-capture" : "unsupported",
    );
  }

  const source = context.createMediaStreamSource(stream);
  // ScriptProcessor : lu par tous les navigateurs, sans fichier de module à charger.
  const processor = context.createScriptProcessor(4096, 1, 1);
  const chunks: Float32Array[] = [];
  const detector = createSilenceDetector({ silenceMs, noSpeechMs });
  let finished = false;
  let resolve!: (result: RecordingResult) => void;
  const done = new Promise<RecordingResult>((r) => (resolve = r));

  function finish(keep: boolean) {
    if (finished) return;
    finished = true;
    clearTimeout(limit);
    processor.onaudioprocess = null;
    source.disconnect();
    processor.disconnect();
    stream.getTracks().forEach((track) => track.stop());
    const rate = context.sampleRate;
    void context.close();
    if (!keep) return resolve({ ok: false, reason: "cancelled" });
    if (!detector.heard) return resolve({ ok: false, reason: "no-speech" });
    const wav = encodeWav(downsample(chunks, rate, SPEECH_RATE));
    resolve({ ok: true, wav: new Blob([wav.buffer as ArrayBuffer], { type: "audio/wav" }) });
  }

  processor.onaudioprocess = (event) => {
    const input = event.inputBuffer.getChannelData(0);
    event.outputBuffer.getChannelData(0).fill(0); // rien n'est rejoué dans le haut-parleur
    chunks.push(new Float32Array(input));
    const level = rms(input);
    onLevel?.(level);
    const state = detector.push(level, (input.length / context.sampleRate) * 1000);
    if (state === "ended" || state === "no-speech") finish(true);
  };
  source.connect(processor);
  processor.connect(context.destination); // nécessaire pour que Chrome traite l'audio (sortie muette)
  const limit = setTimeout(() => finish(true), maxMs);

  return { stop: () => finish(true), cancel: () => finish(false), done };
}
