import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { SPEECH_VOCABULARY, cleanTranscript, speechTranscriptionEnabled, transcribeSpeech } = await import("@/lib/voice/mistral");
const { encodeWav } = await import("@/lib/voice/audio");

const wav = encodeWav(new Int16Array(16_000));
const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("transcription par Mistral (Voxtral)", () => {
  it("inactive sans clé, et seulement en https", async () => {
    vi.stubEnv("MISTRAL_API_KEY", "");
    expect(speechTranscriptionEnabled()).toBe(false);
    expect(await transcribeSpeech(wav)).toEqual({ ok: false, reason: "unavailable" });
    vi.stubEnv("MISTRAL_API_KEY", "cle-factice");
    vi.stubEnv("MISTRAL_API_URL", "http://exemple.test/v1");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await transcribeSpeech(wav)).toEqual({ ok: false, reason: "unavailable" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("envoie le WAV en français avec le vocabulaire du suivi, renvoie le texte nettoyé", async () => {
    vi.stubEnv("MISTRAL_API_KEY", "cle-factice");
    const fetchMock = vi.fn(async () => ok({ model: "voxtral", text: "  Biberon de 120 ml\nà 14 h 30. " }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await transcribeSpeech(wav)).toEqual({ ok: true, text: "Biberon de 120 ml à 14 h 30." });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.mistral.ai/v1/audio/transcriptions");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer cle-factice");
    const form = init.body as FormData;
    expect(form.get("model")).toBe("voxtral-mini-latest");
    expect(form.get("language")).toBe("fr");
    expect(form.getAll("context_bias")).toEqual([...SPEECH_VOCABULARY]);
    const file = form.get("file") as File;
    expect(file.type).toBe("audio/wav");
    expect(file.size).toBe(wav.length);
  });

  it("vocabulaire refusé : nouvel essai sans ; erreurs du service", async () => {
    vi.stubEnv("MISTRAL_API_KEY", "cle-factice");
    const fetchMock = vi.fn().mockResolvedValueOnce(ok({ detail: "context_bias" }, 422)).mockResolvedValueOnce(ok({ text: "couche sale" }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await transcribeSpeech(wav)).toEqual({ ok: true, text: "couche sale" });
    expect((fetchMock.mock.calls[1][1].body as FormData).getAll("context_bias")).toEqual([]);

    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async () => ok({}, 401)));
    expect(await transcribeSpeech(wav)).toEqual({ ok: false, reason: "unavailable" });
    vi.stubGlobal("fetch", vi.fn(async () => ok({}, 500)));
    expect(await transcribeSpeech(wav)).toEqual({ ok: false, reason: "failed" });
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new DOMException("délai", "TimeoutError"))));
    expect(await transcribeSpeech(wav)).toEqual({ ok: false, reason: "failed" });
  });

  it("texte rendu : une ligne, sans balise ni caractère invisible, 300 caractères au plus", () => {
    expect(cleanTranscript("<b>Tétée</b>​ sein gauche\t15 min")).toBe("Tétée sein gauche 15 min");
    expect(cleanTranscript(42)).toBe("");
    expect(cleanTranscript("a".repeat(400))).toHaveLength(300);
  });
});
