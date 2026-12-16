import "server-only";

/**
 * Transcription de la dictée par Mistral AI (Voxtral), activée quand MISTRAL_API_KEY
 * est définie (Vercel, ou .env.local). La clé reste sur le serveur. Seul l'audio de la
 * phrase part vers Mistral (serveurs en Europe), sans nom ni identifiant du compte ;
 * Baby 360 ne garde ni l'audio ni le texte : la phrase revient dans la fenêtre de saisie.
 */
export const MISTRAL_BASE_URL = "https://api.mistral.ai/v1";
const DEFAULT_MODEL = "voxtral-mini-latest";

/** Mots du suivi d'un bébé, orthographiés comme Baby 360 les comprend. */
export const SPEECH_VOCABULARY = [
  "biberon",
  "tétée",
  "allaitement",
  "sein gauche",
  "sein droit",
  "couche",
  "pipi",
  "caca",
  "selles",
  "sieste",
  "dodo",
  "température",
  "fièvre",
  "Doliprane",
  "Efferalgan",
  "Advil",
  "vitamine D",
  "sérum physiologique",
  "lait infantile",
  "lingettes",
  "pédiatre",
  "vaccin",
  "millilitres",
] as const;

export const speechTranscriptionEnabled = () => Boolean(process.env.MISTRAL_API_KEY);

export type Transcription = { ok: true; text: string } | { ok: false; reason: "unavailable" | "failed" };

/** Texte rendu par le modèle → une ligne, sans balises ni caractères de contrôle, 300 caractères au plus. */
export function cleanTranscript(text: unknown): string {
  if (typeof text !== "string") return "";
  return text
    .replace(/<[^>]*>/g, " ")
    .replace(/[\p{Cc}\p{Cf}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

export async function transcribeSpeech(wav: Uint8Array): Promise<Transcription> {
  const key = process.env.MISTRAL_API_KEY;
  const base = (process.env.MISTRAL_API_URL || MISTRAL_BASE_URL).replace(/\/+$/, "");
  if (!key || !base.startsWith("https://")) return { ok: false, reason: "unavailable" };
  const model = process.env.MISTRAL_TRANSCRIBE_MODEL || DEFAULT_MODEL;

  const send = (withVocabulary: boolean) => {
    const form = new FormData();
    form.set("model", model);
    form.set("language", "fr");
    form.set("file", new Blob([wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength) as ArrayBuffer], { type: "audio/wav" }), "dictee.wav");
    if (withVocabulary) for (const term of SPEECH_VOCABULARY) form.append("context_bias", term);
    return fetch(`${base}/audio/transcriptions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      body: form,
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  };

  try {
    let res = await send(true);
    // Vocabulaire refusé par un autre modèle : on retente sans.
    if (res.status === 400 || res.status === 422) res = await send(false);
    if (!res.ok) {
      console.error(`Transcription Mistral : statut ${res.status}`);
      return { ok: false, reason: res.status === 401 || res.status === 403 ? "unavailable" : "failed" };
    }
    const data = (await res.json()) as { text?: unknown };
    return { ok: true, text: cleanTranscript(data.text) };
  } catch (error) {
    console.error(`Transcription Mistral : ${(error as Error)?.name ?? "erreur"}`);
    return { ok: false, reason: "failed" };
  }
}
