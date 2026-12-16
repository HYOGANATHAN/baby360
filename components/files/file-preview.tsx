"use client";

import { DownloadIcon, Loader2Icon, Share2Icon, XIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

type Loaded = { url: string; blob: Blob; fileName: string };

/** Nom du fichier annoncé par le serveur (Content-Disposition), sinon celui donné. */
function fileNameFrom(res: Response, fallback: string) {
  const m = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "");
  return m?.[1] ?? fallback;
}

/**
 * Aperçu plein écran d'un PDF produit par l'application, avec « Quitter ».
 * Le fichier est chargé en mémoire et affiché dans la page : l'application
 * installée (PWA) ne quitte jamais son écran, alors qu'un téléchargement direct
 * l'ouvrait sans moyen d'en revenir. « Enregistrer » le télécharge ;
 * « Partager » (téléphones) l'envoie vers Fichiers, une messagerie…
 * Le bouton retour du téléphone et la touche Échap ferment aussi l'aperçu.
 */
export function FilePreview({ src, title, fallbackName, onClose }: { src: string; title: string; fallbackName: string; onClose: () => void }) {
  const [file, setFile] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Sans lecteur PDF intégré (Chrome sur Android), pas d'aperçu : enregistrer ou partager.
  // (Monté seulement après un clic, jamais côté serveur : navigator existe.)
  const [inline] = useState(() => (navigator as Navigator & { pdfViewerEnabled?: boolean }).pdfViewerEnabled !== false);
  const [canShare, setCanShare] = useState(false);
  const quit = useRef<HTMLButtonElement>(null);
  const pushed = useRef(false);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // Chargement du fichier (avec la session de l'utilisateur), libéré à la fermeture.
  useEffect(() => {
    let url: string | null = null;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(src, { credentials: "same-origin", cache: "no-store" });
        if (!res.ok) throw new Error((await res.text()).slice(0, 200) || "Fichier indisponible.");
        const blob = await res.blob();
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        const fileName = fileNameFrom(res, fallbackName);
        setFile({ url, blob, fileName });
        const shareable = new File([blob], fileName, { type: blob.type });
        setCanShare(typeof navigator.canShare === "function" && navigator.canShare({ files: [shareable] }));
      } catch (e) {
        if (!cancelled) setError(e instanceof Error && e.message ? e.message : "Fichier indisponible.");
      }
    })();
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [src, fallbackName]);

  // Retour du téléphone = Quitter : une entrée d'historique est ajoutée à l'ouverture.
  const close = useCallback(() => {
    if (pushed.current) {
      pushed.current = false;
      history.back();
    } else onCloseRef.current();
  }, []);
  useEffect(() => {
    history.pushState({ apercu: true }, "");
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
    const a = document.createElement("a");
    a.href = file.url;
    a.download = file.fileName;
    a.click();
  };
  const share = async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [new File([file.blob], file.fileName, { type: file.blob.type })], title });
    } catch {
      // Partage annulé par l'utilisateur : rien à faire.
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
          <Button type="button" variant="outline" onClick={share} disabled={!file} className="min-h-11 rounded-full">
            <Share2Icon aria-hidden /> <span className="max-sm:sr-only">Partager</span>
          </Button>
        )}
        <Button type="button" onClick={save} disabled={!file} className="min-h-11 rounded-full">
          <DownloadIcon aria-hidden /> <span className="max-sm:sr-only">Enregistrer</span>
        </Button>
      </div>
      <div className="relative min-h-0 flex-1 bg-muted/40">
        {error ? (
          <p role="alert" className="m-6 rounded-2xl bg-white p-5 text-sm">
            {error}
          </p>
        ) : !file ? (
          <p role="status" className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2Icon aria-hidden className="size-4 animate-spin" /> Préparation du fichier…
          </p>
        ) : inline ? (
          <iframe src={file.url} title={`Aperçu : ${title}`} className="size-full border-0 bg-white" />
        ) : (
          <div className="m-6 grid gap-3 rounded-2xl bg-white p-5 text-sm">
            <p>L&apos;aperçu n&apos;est pas disponible sur cet appareil.</p>
            <p className="text-muted-foreground">
              {canShare ? "Partagez le fichier (Fichiers, messagerie…) ou enregistrez-le." : "Enregistrez le fichier pour l'ouvrir."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
