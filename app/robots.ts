import type { MetadataRoute } from "next";
import { siteOrigin } from "./site-url";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/legal"],
      disallow: ["/admin", "/apliko", "/aktivizo", "/login", "/portal", "/api/"],
    },
    sitemap: `${siteOrigin()}/sitemap.xml`,
  };
}
