"use client";

import { LocateFixedIcon, LoaderCircleIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { type CareFilter, type Radius, careHref } from "@/lib/care/search";

const MESSAGES: Record<number, string> = {
  1: "Accès à la position refusé : saisissez plutôt une ville ou un code postal.",
  2: "Position introuvable pour le moment : saisissez une ville ou un code postal.",
  3: "La recherche de position a pris trop de temps : réessayez ou saisissez une ville.",
};

/** Position du navigateur, arrondie à environ 1 km ; elle n'est ni envoyée à un tiers ni enregistrée. */
export function LocateButton({ filtre, rayon }: { filtre: CareFilter; rayon: Radius }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function locate() {
    if (!("geolocation" in navigator)) {
      setError("Ce navigateur ne donne pas la position : saisissez une ville ou un code postal.");
      return;
    }
    setPending(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Math.round(pos.coords.latitude * 100) / 100;
        const lon = Math.round(pos.coords.longitude * 100) / 100;
        router.push(careHref({ filtre, rayon, lat, lon }));
        setPending(false);
      },
      (err) => {
        setError(MESSAGES[err.code] ?? MESSAGES[2]);
        setPending(false);
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <Button type="button" variant="outline" onClick={locate} disabled={pending} className="min-h-11">
        {pending ? <LoaderCircleIcon aria-hidden className="animate-spin" /> : <LocateFixedIcon aria-hidden />}
        Autour de moi
      </Button>
      {error && (
        <p role="alert" className="max-w-xs text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
