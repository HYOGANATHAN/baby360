import type { MetadataRoute } from "next";

/**
 * Manifeste de l'application installable (PWA) : servi à /manifest.webmanifest
 * et lié automatiquement dans chaque page. Icônes : scripts/make-icons.mjs.
 */
export default function manifest(): MetadataRoute.Manifest {
  const icon = { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" };
  return {
    id: "/",
    name: "Baby 360",
    short_name: "Baby 360",
    description: "Le quotidien de bébé, les achats et l'organisation familiale réunis dans une seule application.",
    lang: "fr",
    dir: "ltr",
    start_url: "/tableau-de-bord",
    scope: "/",
    display: "standalone",
    background_color: "#faf9f6",
    theme_color: "#faf9f6",
    icons: [
      icon,
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Appui long sur l'icône (Android, Windows) : accès direct aux rubriques les plus utilisées
    shortcuts: [
      { name: "Suivi", short_name: "Suivi", description: "Biberon, couche, sommeil, médicament…", url: "/suivi", icons: [icon] },
      { name: "Stocks", short_name: "Stocks", url: "/stocks", icons: [icon] },
      { name: "Santé", short_name: "Santé", url: "/sante", icons: [icon] },
    ],
  };
}
