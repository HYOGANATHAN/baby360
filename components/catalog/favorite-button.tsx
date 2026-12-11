"use client";

import { HeartIcon } from "lucide-react";
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { type FavoriteTarget, setFavorite } from "@/app/(app)/favoris/actions";
import { cn } from "@/lib/utils";

/** Cœur « favori » : mise à jour immédiate, annulée si l'enregistrement échoue. */
export function FavoriteButton({
  target,
  id,
  label,
  initial,
}: {
  target: FavoriteTarget;
  id: string;
  label: string;
  initial: boolean;
}) {
  const [on, setOn] = useOptimistic(initial);
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? `Retirer des favoris : ${label}` : `Ajouter aux favoris : ${label}`}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          setOn(!on);
          const res = await setFavorite(target, id, !on);
          if (!res.ok) toast.error("Le favori n'a pas pu être enregistré.");
        })
      }
      className="grid size-11 shrink-0 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-blush hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <HeartIcon aria-hidden className={cn("size-5", on && "fill-[#c2416b] text-[#c2416b]")} />
    </button>
  );
}
