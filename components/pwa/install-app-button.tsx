"use client";

import { DownloadIcon, ShareIcon, SquarePlusIcon } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

/** Événement « beforeinstallprompt » (Chrome, Edge, Android) : pas encore dans les types du DOM. */
type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const noSubscribe = () => () => {};
/** Déjà ouverte comme application installée ? */
const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
/** iPhone et iPad (y compris l'iPad qui se présente comme un Mac) : installation à la main depuis Safari. */
const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);

/**
 * « Installer » : ajoute Baby 360 à l'écran d'accueil. Sur Android, Chrome et Edge,
 * ouvre la fenêtre d'installation du navigateur ; sur iPhone, explique les 3 gestes
 * dans Safari. Rien n'est affiché si l'application est déjà installée.
 */
export function InstallAppButton({ className, label = "Installer" }: { className?: string; label?: string }) {
  const standalone = useSyncExternalStore(noSubscribe, isStandalone, () => true);
  const ios = useSyncExternalStore(noSubscribe, isIos, () => false);
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [help, setHelp] = useState(false);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault(); // Bouton à nous plutôt que la bannière du navigateur
      setPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setPrompt(null);
      setInstalled(true);
      toast.success("Baby 360 est installée : retrouvez-la sur l'écran d'accueil.");
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (standalone || installed || (!prompt && !ios)) return null;

  async function install() {
    if (!prompt) {
      setHelp(true);
      return;
    }
    await prompt.prompt();
    await prompt.userChoice;
    setPrompt(null);
  }

  return (
    <>
      <Button type="button" variant="outline" size="sm" className={className} onClick={install} title="Installer Baby 360 sur cet appareil">
        <DownloadIcon aria-hidden /> {label}
      </Button>
      <Dialog open={help} onOpenChange={setHelp} title="Installer Baby 360 sur l'iPhone" description="Trois gestes dans Safari : l'application s'ouvre ensuite depuis l'écran d'accueil, en plein écran.">
        <ol className="grid gap-3 text-sm">
          <li className="flex items-center gap-3 rounded-2xl bg-muted p-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink font-bold text-white">1</span>
            <span>
              Touchez <ShareIcon className="inline size-4 align-text-bottom" aria-label="Partager" /> <strong>Partager</strong> en bas de Safari.
            </span>
          </li>
          <li className="flex items-center gap-3 rounded-2xl bg-muted p-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink font-bold text-white">2</span>
            <span>
              Choisissez <SquarePlusIcon className="inline size-4 align-text-bottom" aria-hidden /> <strong>Sur l&apos;écran d&apos;accueil</strong>.
            </span>
          </li>
          <li className="flex items-center gap-3 rounded-2xl bg-muted p-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink font-bold text-white">3</span>
            <span>
              Touchez <strong>Ajouter</strong>.
            </span>
          </li>
        </ol>
      </Dialog>
    </>
  );
}
