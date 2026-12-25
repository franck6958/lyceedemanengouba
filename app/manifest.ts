import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LYMANKONG — Lycée du Manengouba",
    short_name: "LYMANKONG",
    description:
      "Gestion scolaire bilingue du Lycée du Manengouba : notes, bulletins, vie scolaire, scolarité et communication.",
    // Same value as the start page: apps already installed stay the same app.
    id: "/dashboard",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f7f5fe",
    theme_color: "#8b7cf6",
    lang: "fr",
    categories: ["education", "productivity"],
    icons: [
      {
        src: "/icons/tile-192.png?v=3",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/tile-512.png?v=3",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/192.png?v=3",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/512.png?v=3",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    // Shown by the browser in its install window. Those of one form factor
    // must keep the same proportions, or the browser drops the odd ones.
    screenshots: [
      {
        src: "/install/telephone-accueil.png",
        sizes: "780x1688",
        type: "image/png",
        form_factor: "narrow",
        label: "Toute la vie du lycée, réunie au même endroit",
      },
      {
        src: "/install/telephone-bulletin.png",
        sizes: "780x1688",
        type: "image/png",
        form_factor: "narrow",
        label: "Notes, bulletins, présences et scolarité",
      },
      {
        src: "/install/ordinateur-accueil.png",
        sizes: "1280x800",
        type: "image/png",
        form_factor: "wide",
        label: "Toute la vie du lycée, réunie au même endroit",
      },
      {
        src: "/install/ordinateur-connexion.png",
        sizes: "1280x800",
        type: "image/png",
        form_factor: "wide",
        label: "Un espace pour chaque élève, parent et enseignant",
      },
    ],
  };
}
