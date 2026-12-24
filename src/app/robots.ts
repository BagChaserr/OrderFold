import type { MetadataRoute } from "next";
import { IS_LOCAL, SITE_URL } from "@/lib/mode";

export default function robots(): MetadataRoute.Robots {
  // A local-mode copy is for trying things out, so it stays out of search results.
  if (IS_LOCAL) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/auth/",
        "/dashboard",
        "/orders",
        "/settings",
        "/templates",
        "/invite",
        "/reset-password",
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
