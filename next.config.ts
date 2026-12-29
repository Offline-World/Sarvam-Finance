import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Files from public keep their names when they change, so browsers may only keep them for a day.
  headers: async () => [
    {
      source: "/:folder(brand|coins|dispatch|home|papers|people|priya|story|voice)/:file+",
      headers: [{ key: "Cache-Control", value: "public, max-age=86400" }],
    },
  ],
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
