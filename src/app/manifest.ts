import type { MetadataRoute } from "next";

export const dynamic = "force-static";

const base = process.env.DEPLOY_TARGET === "github-pages" ? "/lk-tax-calculator" : "";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LK Tax",
    short_name: "LK Tax",
    description: "See where a Sri Lankan salary goes, in English, Sinhala and Tamil.",
    start_url: `${base}/`,
    display: "standalone",
    background_color: "#0b1b30",
    theme_color: "#0b1b30",
    icons: [
      { src: `${base}/icon-192.png`, sizes: "192x192", type: "image/png" },
      { src: `${base}/icon-512.png`, sizes: "512x512", type: "image/png" },
      { src: `${base}/icon-maskable-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
