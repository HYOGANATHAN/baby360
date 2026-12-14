"use client";

import { BellRingIcon, XIcon } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ALL_PREFS, usePush } from "./use-push";

const KEY = "baby360.rappels-proposes";
const noSubscribe = () => () => {};

/** Accueil : propose une fois d'activer les rappels sur cet appareil (« Plus tard » la masque). */
export function PushPrompt() {
  const push = usePush();
  const dismissedBefore = useSyncExternalStore(noSubscribe, () => localStorage.getItem(KEY) === "1", () => true);
  const [dismissed, setDismissed] = useState(false);
  if (push.status !== "off" || dismissedBefore || dismissed) return null;

  const hide = () => {
    localStorage.setItem(KEY, "1");
    setDismissed(true);
  };
  return (
    <section aria-label="Rappels" className="flex flex-wrap items-center gap-3 rounded-[28px] bg-[linear-gradient(160deg,#ddf4f2,#f5fbfb)] p-4 ring-1 ring-white/80">
      <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-white/80 text-sage-strong" aria-hidden>
        <BellRingIcon className="size-5" />
      </span>
      <p className="min-w-0 flex-1 text-sm">
        <span className="font-semibold">Être prévenu sur ce téléphone ?</span>
        <span className="block text-xs text-muted-foreground">Repas et change : relance 10 min après l&apos;heure prévue. Médicament : 20 min avant.</span>
      </p>
      <Button
        type="button"
        size="sm"
        disabled={push.busy}
        onClick={async () => {
          const result = await push.enable(ALL_PREFS);
          if (result.ok) {
            toast.success(result.message);
            hide();
          } else toast.error(result.message);
        }}
      >
        Activer
      </Button>
      <Button type="button" size="icon" variant="ghost" onClick={hide} aria-label="Plus tard">
        <XIcon aria-hidden />
      </Button>
    </section>
  );
}
