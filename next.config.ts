import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: { "/api/upload-week": ["./rules/**"], "/api/fetch-week": ["./rules/**"], "/api/cron/nightly": ["./rules/**"], "/api/notify/cron": ["./rules/**"] },
  experimental: { serverActions: { bodySizeLimit: "25mb" } },
};

export default nextConfig;
