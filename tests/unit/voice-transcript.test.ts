import { describe, expect, it } from "vitest";
import { mergeTranscript } from "@/lib/voice/transcript";

const fin = (transcript: string) => ({ transcript, isFinal: true });
const tmp = (transcript: string) => ({ transcript, isFinal: false });

describe("texte dicté (reconnaissance vocale du navigateur)", () => {
  it("morceaux successifs séparés par une espace", () => {
    expect(mergeTranscript([fin("biberon de 120 ml"), fin("à 14 h 30")]).text).toBe("biberon de 120 ml à 14 h 30");
  });

  it("Android : résultat final répété, ou cumulé, gardé une seule fois", () => {
    expect(mergeTranscript([fin("biberon de 120 ml"), fin("biberon de 120 ml")]).text).toBe("biberon de 120 ml");
    expect(mergeTranscript([fin("biberon de 120"), fin("biberon de 120 ml à 14 h")]).text).toBe("biberon de 120 ml à 14 h");
    expect(mergeTranscript([fin("biberon"), fin("de 120 ml"), fin("biberon de 120 ml et couche")]).text).toBe("biberon de 120 ml et couche");
    expect(mergeTranscript([fin("Biberon de 120 ml à 14 h"), fin("biberon de 120")]).text).toBe("Biberon de 120 ml à 14 h");
  });

  it("texte provisoire ajouté à la suite, sans répéter le texte final", () => {
    expect(mergeTranscript([fin("biberon de 120 ml"), tmp("à 14")]).text).toBe("biberon de 120 ml à 14");
    expect(mergeTranscript([fin("biberon de 120 ml"), tmp("biberon de 120 ml à 14")])).toMatchObject({ interim: "à 14", text: "biberon de 120 ml à 14" });
    expect(mergeTranscript([tmp("bibe"), tmp("biberon de")]).text).toBe("biberon de");
    expect(mergeTranscript([]).text).toBe("");
    expect(mergeTranscript([fin("  "), tmp("")]).text).toBe("");
  });
});
