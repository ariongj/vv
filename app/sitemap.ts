import type { MetadataRoute } from "next";

const origin = "https://anetari-platform-kosove.ariongj.chatgpt.site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: origin, lastModified: new Date(), changeFrequency: "weekly", priority: 1 },
    { url: `${origin}/legal`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.5 },
  ];
}
