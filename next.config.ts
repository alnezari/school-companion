import type { NextConfig } from "next";

const readerFiles = [
  "./rules/**",
  "./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs",
  "./node_modules/@napi-rs/canvas*/**",
];

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdfjs-dist"],
  outputFileTracingIncludes: {
    "/api/upload-week": readerFiles,
    "/api/fetch-week": readerFiles,
    "/api/cron/nightly": readerFiles,
    "/api/notify/cron": readerFiles,
  },
  experimental: { serverActions: { bodySizeLimit: "25mb" } },
};

export default nextConfig;
