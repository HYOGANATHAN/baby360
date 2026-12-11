import { HeartIcon } from "lucide-react";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 font-bold tracking-tight text-ink ${className}`}>
      <span
        className="relative grid size-10 place-items-center rounded-2xl bg-[linear-gradient(135deg,#5fd8d3,#0b7a78)] text-white shadow-[0_6px_16px_rgb(11_122_120/0.3)]"
        aria-hidden
      >
        <HeartIcon className="size-5 fill-white/90" />
      </span>
      <span className="text-lg">
        Baby <span className="text-sage-strong">360</span>
      </span>
    </span>
  );
}
