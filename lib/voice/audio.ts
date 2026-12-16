/**
 * Audio de la dictée : fonctions pures (testées sans navigateur).
 * La voix est enregistrée en PCM, ramenée à 16 kHz mono et envoyée en WAV :
 * format lu partout, quel que soit le navigateur (Safari n'enregistre pas en WebM).
 */

/** Fréquence envoyée à la transcription (suffisante pour la voix, fichier léger). */
export const SPEECH_RATE = 16_000;
/** 30 s à 16 kHz en 16 bits : ~960 Ko, plus l'en-tête. */
export const MAX_WAV_BYTES = 44 + SPEECH_RATE * 2 * 31;

/** Énergie (RMS) d'un bloc d'échantillons, entre 0 et 1. */
export function rms(samples: Float32Array): number {
  if (!samples.length) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
}

/** Blocs de l'enregistrement → PCM 16 bits à `toRate` (moyenne des échantillons regroupés). */
export function downsample(chunks: readonly Float32Array[], fromRate: number, toRate = SPEECH_RATE): Int16Array {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const input = new Float32Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    input.set(chunk, offset);
    offset += chunk.length;
  }
  const ratio = fromRate / toRate;
  const length = ratio > 1 ? Math.floor(total / ratio) : total;
  const out = new Int16Array(length);
  for (let i = 0; i < length; i++) {
    let value: number;
    if (ratio > 1) {
      const start = Math.floor(i * ratio);
      const end = Math.min(total, Math.floor((i + 1) * ratio));
      let sum = 0;
      for (let j = start; j < end; j++) sum += input[j];
      value = end > start ? sum / (end - start) : 0;
    } else value = input[i];
    const clamped = Math.max(-1, Math.min(1, value));
    out[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  return out;
}

/** WAV PCM 16 bits mono. */
export function encodeWav(samples: Int16Array, rate = SPEECH_RATE): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const ascii = (at: number, s: string) => [...s].forEach((ch, i) => view.setUint8(at + i, ch.charCodeAt(0)));
  ascii(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true); // taille du bloc fmt
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true); // octets par seconde
  view.setUint16(32, 2, true); // octets par échantillon
  view.setUint16(34, 16, true); // bits
  ascii(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, samples[i], true);
  return bytes;
}

/** En-tête d'un WAV PCM mono 16 bits à 16 kHz (le seul format accepté par le serveur). */
export function isSpeechWav(bytes: Uint8Array): boolean {
  if (bytes.length < 44) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  return (
    tag(0) === "RIFF" &&
    tag(8) === "WAVE" &&
    tag(12) === "fmt " &&
    view.getUint16(20, true) === 1 &&
    view.getUint16(22, true) === 1 &&
    view.getUint32(24, true) === SPEECH_RATE &&
    view.getUint16(34, true) === 16
  );
}

/** Durée (s) d'un WAV de la dictée. */
export function wavSeconds(bytes: Uint8Array): number {
  return Math.max(0, bytes.length - 44) / (SPEECH_RATE * 2);
}

export type SilenceOptions = {
  /** Fin de phrase : silence après la dernière parole. */
  silenceMs: number;
  /** Rien dit du tout : on arrête au bout de ce délai. */
  noSpeechMs: number;
  /** Bruit de fond mesuré pendant ce délai, au début. */
  calibrationMs?: number;
};

export type SilenceState = "calibrating" | "waiting" | "speaking" | "ended" | "no-speech";

/**
 * Détecte la parole et la fin de phrase bloc par bloc. Le seuil s'adapte au bruit de
 * fond mesuré au début (pièce calme, voiture, télévision).
 */
export function createSilenceDetector({ silenceMs, noSpeechMs, calibrationMs = 300 }: SilenceOptions) {
  let elapsed = 0;
  let noise = 0;
  let noiseBlocks = 0;
  let threshold = 0.02;
  let heard = false;
  let quietFor = 0;
  let state: SilenceState = "calibrating";
  return {
    get heard() {
      return heard;
    },
    /** Un bloc de `ms` millisecondes, d'énergie `level` ; renvoie l'état après ce bloc. */
    push(level: number, ms: number): SilenceState {
      if (state === "ended" || state === "no-speech") return state;
      elapsed += ms;
      if (elapsed <= calibrationMs && level < 0.05) {
        noise += level;
        noiseBlocks++;
        threshold = Math.max(0.012, Math.min(0.08, (noise / noiseBlocks) * 2.5));
        return state;
      }
      if (level >= threshold) {
        heard = true;
        quietFor = 0;
        state = "speaking";
      } else if (heard) {
        quietFor += ms;
        if (quietFor >= silenceMs) state = "ended";
      } else {
        state = elapsed >= noSpeechMs ? "no-speech" : "waiting";
      }
      return state;
    },
  };
}
