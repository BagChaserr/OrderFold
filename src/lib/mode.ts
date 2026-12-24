/**
 * local: development without outside services. Orders stay in this browser and nothing is billed.
 * cloud: Supabase accounts, server-side plan checks and Stripe.
 * next.config.ts stops a production build that would land in local mode by accident.
 */
export const APP_MODE: "local" | "cloud" =
  process.env.NEXT_PUBLIC_APP_MODE === "local" ? "local" : "cloud";
export const IS_LOCAL = APP_MODE === "local";
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(
  /\/$/,
  "",
);
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "";
