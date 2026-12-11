import { selectBaby } from "@/app/(app)/bebe/actions";
import type { Baby } from "@/types/app";
import { BabySelect } from "./baby-select";

/** Choix du bébé affiché, seulement si le foyer en a plusieurs. */
export function BabySwitcher({ babies, currentId }: { babies: Baby[]; currentId: string }) {
  if (babies.length < 2) return null;
  return (
    <form action={selectBaby}>
      <BabySelect babies={babies.map((b) => ({ id: b.id, name: b.first_name }))} currentId={currentId} />
    </form>
  );
}
