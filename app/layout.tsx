import type { Metadata, Viewport } from "next";
import { Manrope, IBM_Plex_Sans } from "next/font/google";
import "./globals.css";
import "./product.css";
import "./app-ui.css";
import "./legal.css";
import "./voting.css";
import "./cms.css";
import "./qa-ready.css";
import "./mobile.css";
import "./landing-unique.css";
import "./experience.css";
import "./audit-polish.css";
import "./regression-v28.css";
import "./header-donations.css";
import "./donations.css";
// The public site: its shared building blocks, then one stylesheet per page.
import "./site.css";
import "./site-map.css";
import "./site-home.css";
import "./site-levizja.css";
import "./site-qendrat.css";
import "./site-ngjarjet.css";
import "./site-njoftime.css";
import "./site-perfshihu.css";
import "./theme.css";
// Pictures and visual cards, loaded last so they sit on top of the theme.
import "./site-visual.css";
import "./portal-visual.css";
import "./admin-visual.css";
import { siteOrigin } from "./site-url";

const manrope = Manrope({ variable: "--font-heading", subsets: ["latin", "latin-ext"], display: "swap" });
const plex = IBM_Plex_Sans({
  variable: "--font-body",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export function generateMetadata(): Metadata {
  const metadataBase = new URL(siteOrigin());
  const socialImage = new URL("/og.png", metadataBase).toString();
  const title = "Platforma e Anëtarësimit";
  const description = "Aplikim, organizim lokal dhe pjesëmarrje në një platformë të vetme.";
  return {
    title,
    description,
    metadataBase,
    applicationName: "Anëtari",
    manifest: "/manifest.webmanifest",
    // The brand mark itself is white on transparent and disappears on a light
    // browser tab, so the icons carry the mark on its red field.
    icons: {
      icon: [
        { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
        { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
      ],
      shortcut: "/icon-192.png",
      apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    },
    openGraph: {
      title,
      description,
      type: "website",
      siteName: title,
      locale: "sq_AL",
      images: [{ url: socialImage, width: 1200, height: 630, alt: "Platforma e Anëtarësimit" }],
    },
    twitter: { card: "summary_large_image", title, description, images: [socialImage] },
  };
}

// Matches the ribbon at the top of every page, and the dark theme that only
// phones with a dark system preference receive.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(max-width: 760px) and (prefers-color-scheme: dark)", color: "#0f1420" },
    { color: "#141b2d" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="sq">
      <body className={`${manrope.variable} ${plex.variable}`}>{children}</body>
    </html>
  );
}
