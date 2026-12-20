import type { NextConfig } from "next";

const backend = process.env.ORBII_BACKEND_ORIGIN?.replace(/\/$/, "");
if (process.env.VERCEL && !backend) {
  throw new Error("Set ORBII_BACKEND_ORIGIN to the HTTPS Render service URL.");
}
if (backend) {
  const url = new URL(backend);
  if (url.origin !== backend || (process.env.VERCEL && url.protocol !== "https:")) {
    throw new Error("ORBII_BACKEND_ORIGIN must be a backend origin without a path.");
  }
}

const config: NextConfig = {
  outputFileTracingRoot: process.cwd(),
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_ORBII_PROXY: backend ? "1" : "0" },
  async headers() {
    const headers = [{ key: "Cache-Control", value: "private, no-store" }];
    return [{ source: "/api/v1/:path*", headers }, { source: "/orbii-live", headers }];
  },
  async rewrites() {
    if (!backend) return [];
    return [
      { source: "/api/v1/:path*", destination: backend + "/api/v1/:path*" },
      { source: "/orbii-live", destination: backend + "/socket.io/" },
    ];
  },
};

export default config;
