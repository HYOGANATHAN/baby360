import { BabyIcon } from "lucide-react";

/** Photo du bébé si elle existe, sinon l'icône. Le chemin sert de version (cache). */
export function BabyAvatar({ baby, size = "md" }: { baby: { id: string; first_name: string; photo_path: string | null }; size?: "md" | "lg" }) {
  const box = size === "lg" ? "size-20" : "size-14";
  if (baby.photo_path) {
    const version = baby.photo_path.split("/").pop()?.split(".")[0] ?? "";
    return (
      // Lien signé derrière une redirection : next/image n'apporte rien ici.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={`/bebe/${baby.id}/photo?v=${version}`} alt={`Photo de ${baby.first_name}`} className={`${box} rounded-2xl object-cover`} />
    );
  }
  return (
    <span className={`grid ${box} place-items-center rounded-2xl bg-blush text-[#8a3a58]`} aria-hidden>
      <BabyIcon className={size === "lg" ? "size-9" : "size-7"} />
    </span>
  );
}
