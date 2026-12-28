import type { NextConfig } from "next";
import { version } from "./package.json";
import { BASE_PATH } from "./src/lib/site";

const nextConfig: NextConfig = {
  output: "export",
  images: {
    unoptimized: true,
  },
  // Written into the page while it is built
  env: {
    SITE_URL: process.env.SITE_URL ?? "",
    APP_VERSION: version,
    BUILT_ON: new Date().toISOString().slice(0, 10),
  },
  ...(BASE_PATH ? { basePath: BASE_PATH, assetPrefix: `${BASE_PATH}/` } : {}),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
