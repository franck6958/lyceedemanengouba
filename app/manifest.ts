import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "EDUMANENGOUBA — Lycée du Manengouba",
    short_name: "EDUMANENGOUBA",
    description:
      "Gestion scolaire bilingue du Lycée du Manengouba : notes, bulletins, vie scolaire, scolarité et communication.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f7f5fe",
    theme_color: "#8b7cf6",
    icons: [
      {
        src: "/icons/192.png?v=2",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/512.png?v=2",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/512.png?v=2",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
