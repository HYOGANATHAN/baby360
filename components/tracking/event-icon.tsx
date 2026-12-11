import {
  BathIcon,
  BabyIcon,
  CookingPotIcon,
  DropletsIcon,
  MilkIcon,
  MoonIcon,
  NotebookPenIcon,
  PillIcon,
  ThermometerIcon,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { EventType } from "@/lib/tracking/events";

const ICONS: Record<EventType, LucideIcon> = {
  bottle: MilkIcon,
  breastfeeding: BabyIcon,
  pumping: DropletsIcon,
  sleep: MoonIcon,
  diaper: BabyIcon,
  temperature: ThermometerIcon,
  bath: BathIcon,
  solid_food: CookingPotIcon,
  medication: PillIcon,
  note: NotebookPenIcon,
};

/** Classes écrites en toutes lettres pour que Tailwind les détecte. */
const TONES: Record<EventType, string> = {
  bottle: "bg-sky text-[#2f5d86]",
  breastfeeding: "bg-blush text-[#8a3a58]",
  pumping: "bg-blush text-[#8a3a58]",
  sleep: "bg-lavender text-[#5b4791]",
  diaper: "bg-sand text-[#7a5a22]",
  temperature: "bg-low-soft text-low",
  bath: "bg-sky text-[#2f5d86]",
  solid_food: "bg-sand text-[#7a5a22]",
  medication: "bg-lavender text-[#5b4791]",
  note: "bg-sage-soft text-sage-strong",
};

export function EventIcon({ type, className }: { type: EventType; className?: string }) {
  const Icon = ICONS[type];
  return (
    <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", TONES[type], className)} aria-hidden>
      <Icon className="size-5" />
    </span>
  );
}
