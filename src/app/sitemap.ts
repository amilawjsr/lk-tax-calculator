import type { MetadataRoute } from "next";
import { BUILT_ON, SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${SITE_URL}/`, lastModified: BUILT_ON, changeFrequency: "daily" }];
}
