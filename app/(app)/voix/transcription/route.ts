import { requireUser } from "@/lib/auth/dal";
import { RATE_LIMIT_MESSAGE, consumeRateLimit } from "@/lib/rate-limit";
import { MAX_WAV_BYTES, isSpeechWav, wavSeconds } from "@/lib/voice/audio";
import { speechTranscriptionEnabled, transcribeSpeech } from "@/lib/voice/mistral";

/**
 * Dictée : GET dit si la transcription par Mistral est active ; POST (WAV 16 kHz mono,
 * 30 s au plus) renvoie le texte dit. Réservé aux comptes connectés ; 150 phrases par
 * jour et par compte. Ni l'audio ni le texte ne sont conservés.
 */
const NO_STORE = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const fail = (status: number, error: string) => Response.json({ error }, { status, headers: NO_STORE });

export async function GET() {
  await requireUser();
  return Response.json({ enabled: speechTranscriptionEnabled() }, { headers: NO_STORE });
}

export async function POST(request: Request) {
  await requireUser();
  // Envoi depuis une autre origine refusé (le type audio/wav impose déjà un contrôle CORS).
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return fail(403, "Origine refusée.");
  if (!speechTranscriptionEnabled()) return fail(503, "Transcription non configurée.");
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "audio/wav") return fail(415, "Format audio non pris en charge.");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_WAV_BYTES) return fail(413, "Phrase trop longue (30 secondes au plus).");

  const wav = new Uint8Array(await request.arrayBuffer());
  if (wav.length > MAX_WAV_BYTES) return fail(413, "Phrase trop longue (30 secondes au plus).");
  if (!isSpeechWav(wav) || wavSeconds(wav) < 0.3) return fail(400, "Enregistrement illisible.");
  if (!(await consumeRateLimit("voice"))) return fail(429, RATE_LIMIT_MESSAGE);

  const result = await transcribeSpeech(wav);
  if (!result.ok) return fail(result.reason === "unavailable" ? 503 : 502, "La transcription a échoué.");
  return Response.json({ text: result.text }, { headers: NO_STORE });
}
