"use client";

import { RotateCwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Recharge la page demandée (le service worker a servi « Hors ligne » à sa place). */
export function RetryButton() {
  return (
    <Button type="button" className="justify-self-center" onClick={() => window.location.reload()}>
      <RotateCwIcon aria-hidden /> Réessayer
    </Button>
  );
}
