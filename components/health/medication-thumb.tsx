import { PillIcon } from "lucide-react";

/** Vignette du médicament : sa photo si elle a été prise, sinon une pilule. */
export function MedicationThumb({ treatment, className = "size-10" }: { treatment: { id: string; name: string; photo_path?: string | null }; className?: string }) {
  if (treatment.photo_path) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/suivi/traitement/${treatment.id}/photo`} alt={`Photo : ${treatment.name}`} loading="lazy" className={`${className} shrink-0 rounded-xl object-cover ring-1 ring-black/5`} />;
  }
  return (
    <span className={`${className} grid shrink-0 place-items-center rounded-xl bg-lavender text-[#5b4791]`} aria-hidden>
      <PillIcon className="size-4" />
    </span>
  );
}
