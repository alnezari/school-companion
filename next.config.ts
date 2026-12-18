import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  // Keep previews disconnected unless an isolated backend is provisioned.
  ...(process.env.VERCEL_ENV === "preview"
    ? { env: { NEXT_PUBLIC_SUPABASE_URL: "https://preview.invalid", NEXT_PUBLIC_SUPABASE_KEY: "disabled" } }
    : {}),
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "geolocation=(), microphone=()" },
          {
            key: "Content-Security-Policy",
            value:
              "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
          },
        ],
      },
      {
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
    ];
  },
};
export default nextConfig;
