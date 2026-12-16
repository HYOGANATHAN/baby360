import { describe, expect, it } from "vitest";
import { MAX_WAV_BYTES, SPEECH_RATE, createSilenceDetector, downsample, encodeWav, isSpeechWav, rms, wavSeconds } from "@/lib/voice/audio";

describe("audio de la dictée", () => {
  it("WAV 16 kHz mono 16 bits, reconnu par le serveur", () => {
    const wav = encodeWav(new Int16Array([0, 1000, -1000, 32767]));
    expect(wav.length).toBe(44 + 8);
    expect(String.fromCharCode(...wav.subarray(0, 4))).toBe("RIFF");
    expect(isSpeechWav(wav)).toBe(true);
    expect(new DataView(wav.buffer).getInt16(46, true)).toBe(1000);
    expect(wavSeconds(encodeWav(new Int16Array(SPEECH_RATE * 2)))).toBe(2);
    // autre fréquence, autre format, fichier tronqué : refusés
    expect(isSpeechWav(encodeWav(new Int16Array(4), 44_100))).toBe(false);
    expect(isSpeechWav(new TextEncoder().encode("<html>pas un fichier audio, vraiment pas du tout</html>"))).toBe(false);
    expect(isSpeechWav(wav.subarray(0, 40))).toBe(false);
    expect(MAX_WAV_BYTES).toBeGreaterThan(44 + SPEECH_RATE * 2 * 30);
  });

  it("48 kHz → 16 kHz : moyenne de 3 échantillons, valeurs bornées", () => {
    const out = downsample([new Float32Array([0.3, 0.3, 0.3, 1, 1, 1]), new Float32Array([2, 2, 2])], 48_000);
    expect(Array.from(out)).toEqual([Math.trunc(0.3 * 0x7fff), 0x7fff, 0x7fff]);
    expect(Array.from(downsample([new Float32Array([-1, -0.5])], 16_000))).toEqual([-0x8000, -0x4000]);
    expect(rms(new Float32Array([0.5, -0.5]))).toBe(0.5);
    expect(rms(new Float32Array())).toBe(0);
  });

  it("fin de phrase après un silence, seuil adapté au bruit de fond", () => {
    const d = createSilenceDetector({ silenceMs: 1000, noSpeechMs: 5000, calibrationMs: 300 });
    for (let i = 0; i < 3; i++) expect(d.push(0.01, 100)).toBe("calibrating"); // bruit de fond 0,01 → seuil 0,025
    expect(d.push(0.02, 100)).toBe("waiting"); // sous le seuil
    expect(d.push(0.2, 100)).toBe("speaking");
    expect(d.heard).toBe(true);
    for (let i = 0; i < 9; i++) expect(d.push(0.01, 100)).toBe("speaking"); // courte hésitation
    expect(d.push(0.3, 100)).toBe("speaking"); // reprise : le silence repart de zéro
    for (let i = 0; i < 9; i++) d.push(0.01, 100);
    expect(d.push(0.01, 100)).toBe("ended");
    expect(d.push(0.5, 100)).toBe("ended");
  });

  it("rien dit : arrêt au bout du délai", () => {
    const d = createSilenceDetector({ silenceMs: 1000, noSpeechMs: 1000, calibrationMs: 200 });
    let state = d.push(0, 100);
    for (let i = 0; i < 9; i++) state = d.push(0.005, 100);
    expect(state).toBe("no-speech");
    expect(d.heard).toBe(false);
  });
});
