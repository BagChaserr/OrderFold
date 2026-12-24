import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from "next/constants";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const appMode = process.env.NEXT_PUBLIC_APP_MODE ?? "";

/** A production build must never fall into local mode by accident, because local mode has no plan limits. */
function checkEnvironment() {
  if (appMode !== "" && appMode !== "local") {
    throw new Error('NEXT_PUBLIC_APP_MODE can only be "local" or unset.');
  }
  if (appMode === "local") {
    if (process.env.VERCEL_ENV === "production") {
      throw new Error(
        "NEXT_PUBLIC_APP_MODE=local can't be deployed to production. Remove it and set the Supabase variables.",
      );
    }
    if (process.env.STRIPE_SECRET_KEY) {
      throw new Error(
        "NEXT_PUBLIC_APP_MODE=local can't be combined with Stripe keys. Remove one of them.",
      );
    }
    return;
  }
  if (!supabaseUrl || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    throw new Error(
      "Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY for a production build, or set NEXT_PUBLIC_APP_MODE=local to try a build without accounts. See DEPLOYMENT.md.",
    );
  }
}

export default function config(phase: string): NextConfig {
  const isDev = phase === PHASE_DEVELOPMENT_SERVER;
  // `next typegen` also reports the build phase, but it only writes route types.
  if (phase === PHASE_PRODUCTION_BUILD && !process.argv.includes("typegen")) checkEnvironment();

  const csp = [
    "default-src 'self'",
    // Next.js needs inline scripts on static pages. SECURITY.md explains the trade-off.
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self' ${supabaseUrl}${isDev ? " ws: http://127.0.0.1:* http://localhost:*" : ""}`.trim(),
    "worker-src 'self' blob:",
    "frame-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://checkout.stripe.com https://billing.stripe.com",
    "frame-ancestors 'none'",
  ].join("; ");

  return {
    // Lets the local-mode and cloud-mode builds used by the end-to-end tests sit side by side.
    distDir: process.env.ORDERFOLD_DIST_DIR || ".next",
    poweredByHeader: false,
    // CLAUDE.md is this repository's own guide for coding agents.
    agentRules: false,
    experimental: { agentUpgrade: false },
    // Loaded by Node.js as it is. Its zip reader names an optional Amazon package that isn't installed.
    serverExternalPackages: ["exceljs"],
    reactStrictMode: true,
    typedRoutes: false,
    env: {
      // Development with no Supabase project runs in local mode.
      NEXT_PUBLIC_APP_MODE: appMode || (isDev && !supabaseUrl ? "local" : ""),
    },
    outputFileTracingIncludes: { "/api/exports": ["./public/fonts/*.ttf"] },
    async headers() {
      return [
        {
          source: "/(.*)",
          headers: [
            { key: "Content-Security-Policy", value: csp },
            { key: "X-Content-Type-Options", value: "nosniff" },
            { key: "X-Frame-Options", value: "DENY" },
            { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
            {
              key: "Permissions-Policy",
              value: "camera=(), microphone=(), geolocation=(), payment=()",
            },
            { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
            { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          ],
        },
        {
          source: "/fonts/(.*)",
          headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
        },
      ];
    },
  };
}
