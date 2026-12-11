import "server-only";
import { type AllowedMime, MIME_EXTENSION, detectMime, formatBytes } from "@/lib/health";
import { createClient } from "@/lib/supabase/server";

/** Fichiers privés du foyer (Supabase Storage, chemin « <foyer>/<uuid>.<ext> »). */

export type Bucket = "medical-documents" | "baby-photos";

export type CheckedUpload = { ok: true; bytes: Uint8Array; mime: AllowedMime; size: number } | { ok: false; error: string };

/** Vérifie taille et type réel (premiers octets) ; le nom et le type annoncés ne comptent pas. */
export async function checkUpload(file: unknown, maxBytes: number, accept: AllowedMime[]): Promise<CheckedUpload> {
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choisissez un fichier." };
  if (file.size > maxBytes) return { ok: false, error: `Fichier trop lourd (${formatBytes(file.size)}) : ${formatBytes(maxBytes)} maximum.` };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = detectMime(bytes);
  if (!mime || !accept.includes(mime)) {
    const names = accept.map((m) => MIME_EXTENSION[m].toUpperCase()).join(", ");
    return { ok: false, error: `Format non accepté : ${names} uniquement.` };
  }
  return { ok: true, bytes, mime, size: file.size };
}

export async function uploadToHousehold(bucket: Bucket, householdId: string, upload: { bytes: Uint8Array; mime: AllowedMime }) {
  const supabase = await createClient();
  const path = `${householdId}/${crypto.randomUUID()}.${MIME_EXTENSION[upload.mime]}`;
  const { error } = await supabase.storage.from(bucket).upload(path, upload.bytes, { contentType: upload.mime, upsert: false });
  return error ? null : path;
}

export async function removeFromStorage(bucket: Bucket, path: string) {
  const supabase = await createClient();
  await supabase.storage.from(bucket).remove([path]);
}

/** Lien temporaire (par défaut 60 s), généré seulement si RLS autorise la lecture. */
export async function signedUrl(bucket: Bucket, path: string, seconds = 60, download?: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, seconds, download ? { download } : undefined);
  return error ? null : data.signedUrl;
}
