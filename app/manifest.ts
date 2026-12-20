import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Platforma e Anëtarësimit — koncept QA",
    short_name: "Anëtari",
    description:
      "Aplikim, organizim lokal dhe pjesëmarrje në një platformë të vetme. Mjedis testimi me të dhëna fiktive.",
    lang: "sq",
    dir: "ltr",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f3f5f9",
    theme_color: "#141b2d",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
