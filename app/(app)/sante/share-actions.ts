"use server";

import { z } from "zod";
import { getAppContext, getBabies, requireArea } from "@/lib/auth/dal";
import { TRIAL_LOCKED } from "@/lib/auth/trial";
import { RATE_LIMIT_MESSAGE, consumeRateLimit } from "@/lib/rate-limit";
import { renderTrackingReport } from "@/lib/report/render";
import { isReportDays } from "@/lib/report/tracking-report";
import { SHARE_LINK_DAYS } from "@/lib/share";
import { createClient } from "@/lib/supabase/server";

/**
 * Liens à envoyer par e-mail (rapport de suivi, carte mutuelle, ordonnance) :
 * lien Supabase signé, valable SHARE_LINK_DAYS jours, créé seulement si la RLS
 * autorise la lecture. Le site n'envoie aucun e-mail : la messagerie de
 * l'utilisateur s'ouvre avec le lien.
 */
export type ShareLink = { ok: true; url: string; expiresAt: string } | { ok: false; message: string };

const SECONDS = SHARE_LINK_DAYS * 86_400;
const SHARE_FOLDER = "envois";

const expiry = () => new Date(Date.now() + SECONDS * 1000).toISOString();

export async function shareDocumentLink(documentId: string): Promise<ShareLink> {
  await requireArea("sante");
  const { user } = await getAppContext();
  if (user.isAnonymous) return { ok: false, message: TRIAL_LOCKED.upload };
  if (!z.uuid().safeParse(documentId).success) return { ok: false, message: "Document introuvable." };
  if (!(await consumeRateLimit("share"))) return { ok: false, message: RATE_LIMIT_MESSAGE };
  const supabase = await createClient();
  const { data } = await supabase.from("medical_documents").select("title, storage_path").eq("id", documentId).maybeSingle();
  if (!data) return { ok: false, message: "Document introuvable." };
  const ext = data.storage_path.split(".").pop();
  const download = `${data.title.replace(/[^\p{L}\p{N} _-]/gu, "")}.${ext}`;
  const { data: signed, error } = await supabase.storage.from("medical-documents").createSignedUrl(data.storage_path, SECONDS, { download });
  if (error || !signed) return { ok: false, message: "Le lien n'a pas pu être créé." };
  return { ok: true, url: signed.signedUrl, expiresAt: expiry() };
}

export async function shareReportLink(babyId: string, days: string): Promise<ShareLink> {
  await requireArea("suivi");
  await requireArea("sante");
  const { household, user } = await getAppContext();
  if (user.isAnonymous) return { ok: false, message: TRIAL_LOCKED.upload };
  const baby = (await getBabies()).find((b) => b.id === babyId);
  if (!baby) return { ok: false, message: "Bébé introuvable." };
  if (!(await consumeRateLimit("share"))) return { ok: false, message: RATE_LIMIT_MESSAGE };
  const { pdf, fileName } = await renderTrackingReport(baby, isReportDays(days) ? Number(days) : 7);

  const supabase = await createClient();
  const folder = `${household.id}/${SHARE_FOLDER}`;
  // Les rapports envoyés il y a plus de SHARE_LINK_DAYS jours ne servent plus : on les efface.
  const { data: old } = await supabase.storage.from("medical-documents").list(folder, { limit: 100 });
  const stale = (old ?? []).filter((f) => f.created_at && Date.parse(f.created_at) < Date.now() - SECONDS * 1000).map((f) => `${folder}/${f.name}`);
  if (stale.length) await supabase.storage.from("medical-documents").remove(stale);

  const path = `${folder}/${crypto.randomUUID()}.pdf`;
  const { error: upErr } = await supabase.storage.from("medical-documents").upload(path, pdf, { contentType: "application/pdf", upsert: false });
  if (upErr) return { ok: false, message: "Le rapport n'a pas pu être préparé." };
  const { data: signed, error } = await supabase.storage.from("medical-documents").createSignedUrl(path, SECONDS, { download: fileName });
  if (error || !signed) return { ok: false, message: "Le lien n'a pas pu être créé." };
  return { ok: true, url: signed.signedUrl, expiresAt: expiry() };
}
