import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/legal"],
      disallow: ["/admin", "/apliko", "/aktivizo", "/login", "/portal", "/api/"],
    },
    sitemap: "https://anetari-platform-kosove.ariongj.chatgpt.site/sitemap.xml",
  };
}
