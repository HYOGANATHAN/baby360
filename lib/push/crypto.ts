/**
 * Web Push sans dépendance : chiffrement du message (RFC 8291, « aes128gcm »)
 * et signature VAPID (RFC 8292), avec le module crypto de Node.
 * Le service de notification (Google, Apple, Microsoft, Mozilla) ne voit que
 * le message chiffré : seul l'appareil abonné peut le lire.
 */
import { createCipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, sign } from "node:crypto";

const b64url = (buf: Uint8Array) => Buffer.from(buf).toString("base64url");
export const fromB64url = (value: string) => Buffer.from(value, "base64url");

const hkdf = (salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number) => Buffer.from(hkdfSync("sha256", ikm, salt, info, length));

/** Taille d'enregistrement annoncée (un seul enregistrement : le message est court). */
const RECORD_SIZE = 4096;

/**
 * Chiffre `payload` pour un abonnement (clé publique `p256dh` et secret `auth` du navigateur).
 * `senderPrivate` et `salt` ne servent qu'aux tests (vecteurs de la RFC) : aléatoires sinon.
 */
export function encryptPayload(
  payload: Uint8Array,
  subscription: { p256dh: string; auth: string },
  opts: { senderPrivate?: Uint8Array; salt?: Uint8Array } = {},
): Buffer {
  const uaPublic = fromB64url(subscription.p256dh);
  const authSecret = fromB64url(subscription.auth);
  if (uaPublic.length !== 65 || authSecret.length !== 16) throw new Error("Abonnement invalide.");

  const ecdh = createECDH("prime256v1");
  if (opts.senderPrivate) ecdh.setPrivateKey(Buffer.from(opts.senderPrivate));
  else ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(uaPublic);

  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic]);
  const ikm = hkdf(authSecret, shared, keyInfo, 32);
  const salt = Buffer.from(opts.salt ?? randomBytes(16));
  const cek = hkdf(salt, ikm, Buffer.from("Content-Encoding: aes128gcm\0"), 16);
  const nonce = hkdf(salt, ikm, Buffer.from("Content-Encoding: nonce\0"), 12);

  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  // 0x02 : délimiteur du dernier (et seul) enregistrement, sans bourrage
  const body = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);

  const header = Buffer.alloc(21);
  salt.copy(header, 0);
  header.writeUInt32BE(RECORD_SIZE, 16);
  header.writeUInt8(asPublic.length, 20);
  return Buffer.concat([header, asPublic, body]);
}

export type VapidKeys = { publicKey: string; privateKey: string; subject: string };

/** En-tête « Authorization » VAPID pour l'origine du service de notification (valable 12 h). */
export function vapidAuthorization(endpoint: string, keys: VapidKeys, now = new Date()): string {
  const pub = fromB64url(keys.publicKey);
  if (pub.length !== 65) throw new Error("Clé publique VAPID invalide.");
  const key = createPrivateKey({
    key: { kty: "EC", crv: "P-256", d: keys.privateKey, x: b64url(pub.subarray(1, 33)), y: b64url(pub.subarray(33, 65)) },
    format: "jwk",
  });
  const enc = (v: object) => Buffer.from(JSON.stringify(v)).toString("base64url");
  const unsigned = `${enc({ typ: "JWT", alg: "ES256" })}.${enc({ aud: new URL(endpoint).origin, exp: Math.floor(now.getTime() / 1000) + 12 * 3600, sub: keys.subject })}`;
  const signature = sign("sha256", Buffer.from(unsigned), { key, dsaEncoding: "ieee-p1363" });
  return `vapid t=${unsigned}.${b64url(signature)}, k=${keys.publicKey}`;
}
