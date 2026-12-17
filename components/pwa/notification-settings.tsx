"use client";

import { BellOffIcon, BellRingIcon, SendIcon } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { type PushPrefs, sendTestPush } from "@/app/(app)/parametres/push-actions";
import { Button } from "@/components/ui/button";
import { InstallAppButton } from "./install-app-button";
import { ALL_PREFS, usePush } from "./use-push";

const CHOICES: { key: keyof PushPrefs; label: string; hint: string }[] = [
  { key: "feed", label: "Repas", hint: "Relance 10 min après l'heure prévue si rien n'est noté" },
  { key: "diaper", label: "Change", hint: "Relance 10 min après l'heure prévue si rien n'est noté" },
  { key: "medication", label: "Médicament", hint: "20 min avant chaque prise d'un traitement" },
  { key: "stock", label: "Stock bas", hint: "Quand un stock passe sous son seuil (10 % du dernier achat, ou le vôtre)" },
];

const notice = (text: string) => <p className="rounded-2xl bg-muted px-3 py-2.5 text-sm">{text}</p>;

/** Réglage des notifications de cet appareil (page Paramètres). */
export function NotificationSettings() {
  const push = usePush();
  const [testing, startTest] = useTransition();
  const prefs = push.prefs ?? ALL_PREFS;

  if (push.status === "loading") return <p className="text-sm text-muted-foreground">Vérification de l&apos;appareil…</p>;
  if (push.status === "unsupported") return notice("Ce navigateur ne permet pas les notifications. Essayez avec Chrome, Edge, Firefox ou Safari à jour.");
  if (push.status === "unconfigured") return notice("Les notifications ne sont pas encore configurées sur ce site.");
  if (push.status === "no-worker") return notice("Les notifications fonctionnent sur le site en ligne (pas en mode développement).");
  if (push.status === "needs-install") {
    return (
      <div className="grid gap-3">
        {notice("Sur iPhone, les notifications demandent d'installer Baby 360 sur l'écran d'accueil (iOS 16.4 ou plus), puis de l'ouvrir depuis son icône.")}
        <InstallAppButton className="justify-self-start" label="Installer l'application" />
      </div>
    );
  }
  if (push.status === "denied") {
    return notice("Les notifications sont bloquées pour Baby 360. Autorisez-les dans les réglages du navigateur ou du téléphone, puis revenez ici.");
  }

  const on = push.status === "on";
  async function toggle(key: keyof PushPrefs, value: boolean) {
    const result = await push.update({ ...prefs, [key]: value });
    if (!result.ok) toast.error(result.message);
  }

  return (
    <div className="grid gap-4">
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Rappels sur cet appareil</legend>
        {CHOICES.map((c) => (
          <label key={c.key} className="flex cursor-pointer items-start gap-3 rounded-2xl bg-white/70 p-3 ring-1 ring-black/5 has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
            <input type="checkbox" className="mt-0.5 size-5 accent-[var(--color-sage-strong)]" checked={prefs[c.key]} disabled={push.busy} onChange={(e) => void toggle(c.key, e.target.checked)} />
            <span className="text-sm">
              <span className="font-semibold">{c.label}</span>
              <span className="block text-xs text-muted-foreground">{c.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {on ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={testing}
            onClick={() =>
              startTest(async () => {
                const result = await sendTestPush(push.endpoint);
                if (result.ok) toast.success(result.message);
                else toast.error(result.message);
              })
            }
          >
            <SendIcon aria-hidden /> {testing ? "Envoi…" : "Envoyer une notification d'essai"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={push.busy}
            onClick={async () => {
              const result = await push.disable();
              if (result.ok) toast.success(result.message);
              else toast.error(result.message);
            }}
          >
            <BellOffIcon aria-hidden /> Désactiver sur cet appareil
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          className="justify-self-start"
          disabled={push.busy}
          onClick={async () => {
            const result = await push.enable(prefs);
            if (result.ok) toast.success(result.message);
            else toast.error(result.message);
          }}
        >
          <BellRingIcon aria-hidden /> {push.busy ? "Activation…" : "Activer les notifications"}
        </Button>
      )}
      <p className="text-xs text-muted-foreground">
        Chaque appareil se règle à part (téléphone de papa, de maman…). L&apos;heure prévue est celle de « Prochain repas » et « Prochain change » sur l&apos;accueil. Le
        contenu des notifications est chiffré : le service de notification du téléphone ne peut pas le lire.
      </p>
    </div>
  );
}
