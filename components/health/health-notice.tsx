import { ShieldAlertIcon } from "lucide-react";

/** Rappel : hébergement de données de santé non certifié dans ce MVP. */
export function HealthNotice() {
  return (
    <p className="mb-5 flex gap-2 rounded-xl bg-lavender/60 px-4 py-3 text-sm text-ink">
      <ShieldAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        <strong>Version de démonstration.</strong> Les données de santé demandent un hébergement certifié (HDS) qui n&apos;est pas encore en place :
        n&apos;enregistrez pas d&apos;informations ni de documents médicaux réels. Ce dossier ne remplace pas le carnet de santé ni l&apos;avis d&apos;un
        professionnel.
      </span>
    </p>
  );
}
