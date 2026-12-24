import type { MetadataRoute } from "next";
import { GUIDES, TOOLS } from "@/content/nav";
import { SITE_URL } from "@/lib/mode";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    "",
    "/features",
    "/pricing",
    "/demo",
    "/tools",
    ...TOOLS.map((tool) => `/tools/${tool.slug}`),
    "/guides",
    ...GUIDES.map((guide) => `/guides/${guide.slug}`),
    "/help",
    "/contact",
    "/privacy",
    "/terms",
  ].map((path) => ({ url: `${SITE_URL}${path}` }));
}
