import { createECDH, createPublicKey, verify } from "node:crypto";
import { describe, expect, it } from "vitest";
import { encryptPayload, fromB64url, vapidAuthorization } from "@/lib/push/crypto";
import { decryptPayload } from "../push-decrypt";

describe("Web Push", () => {
  it("chiffre comme l'exemple de la RFC 8291 (annexe A)", () => {
    const body = encryptPayload(Buffer.from("When I grow up, I want to be a watermelon"), {
      p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
      auth: "BTBZMqHH6r4Tts7J_aSIgg",
    }, { senderPrivate: fromB64url("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw"), salt: fromB64url("DGv6ra1nlYgDCS1FRnbzlw") });
    expect(body.toString("base64url")).toBe(
      "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
    );
  });

  it("l'appareil abonné relit le message ; un autre non", () => {
    const ua = createECDH("prime256v1");
    ua.generateKeys();
    const sub = { p256dh: ua.getPublicKey().toString("base64url"), auth: Buffer.alloc(16, 7).toString("base64url") };
    const body = encryptPayload(Buffer.from(JSON.stringify({ title: "Biberon dans 10 min" })), sub);
    expect(JSON.parse(decryptPayload(body, ua.getPrivateKey(), fromB64url(sub.auth)).toString())).toEqual({ title: "Biberon dans 10 min" });
    const other = createECDH("prime256v1");
    other.generateKeys();
    expect(() => decryptPayload(body, other.getPrivateKey(), fromB64url(sub.auth))).toThrow();
  });

  it("signe le jeton VAPID (ES256) pour l'origine du service", () => {
    const ecdh = createECDH("prime256v1");
    ecdh.generateKeys();
    const keys = { publicKey: ecdh.getPublicKey().toString("base64url"), privateKey: ecdh.getPrivateKey().toString("base64url"), subject: "https://baby360.vercel.app" };
    const header = vapidAuthorization("https://fcm.googleapis.com/fcm/send/abc", keys, new Date("2026-12-14T10:00:00Z"));
    const [, token, k] = /^vapid t=([^,]+), k=(.+)$/.exec(header)!;
    expect(k).toBe(keys.publicKey);
    const [h, p, s] = token.split(".");
    expect(JSON.parse(Buffer.from(p, "base64url").toString())).toEqual({ aud: "https://fcm.googleapis.com", exp: Date.parse("2026-12-14T10:00:00Z") / 1000 + 12 * 3600, sub: "https://baby360.vercel.app" });
    const pub = fromB64url(keys.publicKey);
    const key = createPublicKey({ key: { kty: "EC", crv: "P-256", x: pub.subarray(1, 33).toString("base64url"), y: pub.subarray(33).toString("base64url") }, format: "jwk" });
    expect(verify("sha256", Buffer.from(`${h}.${p}`), { key, dsaEncoding: "ieee-p1363" }, fromB64url(s))).toBe(true);
  });
});
