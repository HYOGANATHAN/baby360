"use client";

import { DownloadIcon, Loader2Icon, Share2Icon, XIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/** Réponse d'aperçu : pages en SVG et fichier PDF (base64), cf. /statistiques/rapport?apercu=1. */
type PreviewResponse = { fileName: string; pages: string[]; pdf: string };
type Loaded = { pdf: Blob; fileName: string; pageUrls: string[] };

const isPreview = (v: unknown): v is PreviewResponse =>
  typeof v === "object" &&
  v !== null &&
  typeof (v as PreviewResponse).fileName === "string" &&
  typeof (v as PreviewResponse).pdf === "string" &&
  Array.isArray((v as PreviewResponse).pages) &&
  (v as PreviewResponse).pages.every((p) => typeof p === "string");

const base64Bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/**
 * Aperçu plein écran d'un PDF produit par l'application, avec « Quitter ».
 * Les pages arrivent en SVG et s'affichent en images : même rendu sur iPhone,
 * Android et ordinateur, sans lecteur PDF. L'application installée (PWA) ne
 * quitte jamais son écran. « Enregistrer » télécharge le PDF ; « Partager »
 * (téléphones) l'envoie vers Fichiers, une messagerie… Le retour du téléphone
 * et la touche Échap ferment aussi l'aperçu.
 */
export function FilePreview({ src, title, onClose }: { src: string; title: string; onClose: () => void }) {
  const [file, setFile] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [canShare, setCanShare] = useState(false);
  const quit = useRef<HTMLButtonElement>(null);
  const pushed = useRef(false);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // Pages en images (adresses blob:, libérées à la fermeture) : aucun script possible dans une image SVG.
  useEffect(() => {
    let cancelled = false;
    let urls: string[] = [];
    (async () => {
      try {
        const res = await fetch(src, { credentials: "same-origin", cache: "no-store" });
        if (!res.ok) throw new Error((await res.text()).slice(0, 200) || "Rapport indisponible.");
        const body: unknown = await res.json();
        if (!isPreview(body)) throw new Error("Rapport illisible.");
        if (cancelled) return;
        const pdf = new Blob([base64Bytes(body.pdf)], { type: "application/pdf" });
        urls = body.pages.map((svg) => URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })));
        setFile({ pdf, fileName: body.fileName, pageUrls: urls });
        const shareable = new File([pdf], body.fileName, { type: "application/pdf" });
        setCanShare(typeof navigator.canShare === "function" && navigator.canShare({ files: [shareable] }));
      } catch (e) {
        if (!cancelled) setError(e instanceof Error && e.message ? e.message : "Rapport indisponible.");
      }
    })();
    return () => {
      cancelled = true;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [src]);

  // Retour du téléphone = Quitter : une entrée d'historique est ajoutée à l'ouverture.
  const close = useCallback(() => {
    if (pushed.current) {
      pushed.current = false;
      history.back();
    } else onCloseRef.current();
  }, []);
  useEffect(() => {
    history.pushState({ ...history.state, apercu: true }, "");
    pushed.current = true;
    const onPop = () => {
      pushed.current = false;
      onCloseRef.current();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    quit.current?.focus();
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [close]);

  const save = () => {
    if (!file) return;
    const url = URL.createObjectURL(file.pdf);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  };
  const share = async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [new File([file.pdf], file.fileName, { type: "application/pdf" })], title });
    } catch {
      // Partage annulé : rien à faire.
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={`Aperçu : ${title}`} className="fixed inset-0 z-[60] flex flex-col bg-background">
      <div className="flex items-center gap-2 border-b bg-white/90 px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur">
        <Button ref={quit} type="button" variant="outline" onClick={close} className="min-h-11 rounded-full">
          <XIcon aria-hidden /> Quitter
        </Button>
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{title}</p>
        {canShare && (
          <Button type="button" variant="outline" onClick={share} disabled={!file} className="min-h-11 rounded-full" aria-label="Partager le PDF">
            <Share2Icon aria-hidden /> <span className="max-sm:hidden">Partager</span>
          </Button>
        )}
        <Button type="button" onClick={save} disabled={!file} className="min-h-11 rounded-full" aria-label="Enregistrer le PDF">
          <DownloadIcon aria-hidden /> <span className="max-sm:hidden">Enregistrer</span>
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-muted/50 px-3 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {error ? (
          <p role="alert" className="mx-auto max-w-2xl rounded-2xl bg-white p-5 text-sm">
            {error}
          </p>
        ) : !file ? (
          <p role="status" className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2Icon aria-hidden className="size-4 animate-spin" /> Préparation du rapport…
          </p>
        ) : (
          <ol aria-label="Pages du rapport" className="mx-auto grid max-w-3xl gap-4">
            {file.pageUrls.map((url, i) => (
              <li key={url} className="overflow-hidden rounded-md bg-white shadow-md ring-1 ring-border">
                {/* Image SVG locale (blob:) : next/image n'apporte rien. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt={`Page ${i + 1} sur ${file.pageUrls.length}`} className="block h-auto w-full" />
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
