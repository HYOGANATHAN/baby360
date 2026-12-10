import { BabyIcon } from "lucide-react";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 font-bold tracking-tight text-ink ${className}`}>
      <span className="grid size-9 place-items-center rounded-xl bg-sage text-white shadow-sm" aria-hidden>
        <BabyIcon className="size-5" />
      </span>
      <span className="text-lg">
        Baby <span className="text-sage-strong">360</span>
      </span>
    </span>
  );
}
