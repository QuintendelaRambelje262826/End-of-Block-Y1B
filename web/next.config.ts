import type { NextConfig } from "next";
import { contentSecurityPolicy, fixedHeaders, imageHost } from "./lib/security";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Hero portraits and rank badges load through the site's own image optimisation, so the viewer's browser
  // never contacts the Deadlock API. Only the asset folders of that bucket, so the server is no open proxy.
  // Hero art is never committed to this repo (Valve's terms; see design/README.md).
  images: {
    // No query string (search: ""), so the optimiser can't be asked for endless variants of one image.
    remotePatterns: [
      { protocol: "https", hostname: imageHost, pathname: "/assets-api-res/images/heroes/**", search: "" },
      { protocol: "https", hostname: imageHost, pathname: "/assets-api-res/images/ranks/**", search: "" },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    const development = process.env.NODE_ENV === "development";
    const https = Boolean(process.env.VERCEL);
    return [
      {
        source: "/:path*",
        headers: [...fixedHeaders, { key: "Content-Security-Policy", value: contentSecurityPolicy({ development, https }) }],
      },
    ];
  },
};

export default nextConfig;
