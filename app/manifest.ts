import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "EDUBINKONGSAMBA — Lycée Bilingue de Nkongsamba",
    short_name: "EDUBINKONGSAMBA",
    description:
      "Gestion scolaire bilingue du Lycée Bilingue de Nkongsamba : notes, bulletins, vie scolaire, scolarité et communication.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f7f5fe",
    theme_color: "#8b7cf6",
    icons: [
      {
        src: "/icons/192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
