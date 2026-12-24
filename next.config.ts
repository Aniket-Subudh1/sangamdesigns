import type { NextConfig } from "next";
import { ORIGINAL_WIDTH, PHOTO_WIDTHS } from "./lib/photo-sizes";

const nextConfig: NextConfig = {
  images: {
    imageSizes: PHOTO_WIDTHS.filter((w) => w < 640),
    deviceSizes: [...PHOTO_WIDTHS.filter((w) => w >= 640), ORIGINAL_WIDTH],
  },
  cacheComponents: true,
  partialPrefetching: true,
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
