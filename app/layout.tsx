import type { Metadata } from "next";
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
import "./editorial-copy.css";
import "./regression-v28.css";
import "./header-donations.css";
import "./donations.css";
import "./theme.css";

const manrope = Manrope({ variable: "--font-heading", subsets: ["latin", "latin-ext"], display: "swap" });
const plex = IBM_Plex_Sans({
  variable: "--font-body",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export function generateMetadata(): Metadata {
  const metadataBase = new URL(
    process.env.PUBLIC_APP_URL || "https://mediumseagreen-ferret-808197.hostingersite.com",
  );
  const socialImage = new URL("/og.png", metadataBase).toString();
  const title = "Platforma e Anëtarësimit";
  const description = "Aplikim, organizim lokal dhe pjesëmarrje në një platformë të vetme.";
  return {
    title,
    description,
    metadataBase,
    icons: { icon: "/vv-logo.png", shortcut: "/vv-logo.png" },
    openGraph: {
      title,
      description,
      type: "website",
      images: [{ url: socialImage, width: 1200, height: 630, alt: "Platforma e Anëtarësimit" }],
    },
    twitter: { card: "summary_large_image", title, description, images: [socialImage] },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="sq">
      <body className={`${manrope.variable} ${plex.variable}`}>{children}</body>
    </html>
  );
}
