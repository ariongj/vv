import type { MetadataRoute } from "next";
import { siteOrigin } from "./site-url";

// Only the pages meant for search engines; everything behind sign-in and the
// donation preview declare themselves noindex.
export default function sitemap(): MetadataRoute.Sitemap {
  const origin = siteOrigin();
  return [
    { url: `${origin}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${origin}/levizja`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${origin}/qendrat`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${origin}/ngjarjet`, changeFrequency: "daily", priority: 0.8 },
    { url: `${origin}/njoftime`, changeFrequency: "daily", priority: 0.8 },
    { url: `${origin}/perfshihu`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${origin}/legal`, changeFrequency: "monthly", priority: 0.5 },
  ];
}
