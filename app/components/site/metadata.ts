import type { Metadata } from "next";
import { siteOrigin } from "../../site-url";

const SITE_NAME = "Platforma e Anëtarësimit";

/**
 * The metadata of a public page: its title, an absolute canonical address and the social card with the
 * same title and description. Call it from the page's generateMetadata(), so the address is read per
 * request.
 */
export function sitePageMetadata({
  path,
  title,
  description,
}: {
  /** The page's own path, such as "/levizja". */
  path: string;
  /** The whole title, written out in the page: "Lëvizja — Platforma e Anëtarësimit". */
  title: string;
  description: string;
}): Metadata {
  const origin = siteOrigin();
  const url = `${origin}${path}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      type: "website",
      siteName: SITE_NAME,
      locale: "sq_AL",
      images: [{ url: `${origin}/og.png`, width: 1200, height: 630, alt: SITE_NAME }],
    },
    twitter: { card: "summary_large_image", title, description, images: [`${origin}/og.png`] },
  };
}
