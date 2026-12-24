import "server-only";

const read = (name: string): string => process.env[name]?.trim() ?? "";

/** Secrets are read when a request needs them, so a missing one never breaks the build. */
export const env = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
  get supabaseSecret() {
    return read("SUPABASE_SECRET_KEY");
  },
  get stripeSecret() {
    return read("STRIPE_SECRET_KEY");
  },
  get stripeWebhookSecret() {
    return read("STRIPE_WEBHOOK_SECRET");
  },
  get stripePrices() {
    return {
      starter: read("STRIPE_PRICE_STARTER"),
      professional: read("STRIPE_PRICE_PROFESSIONAL"),
      business: read("STRIPE_PRICE_BUSINESS"),
      orderPass: read("STRIPE_PRICE_ORDER_PASS"),
    };
  },
  /** Live keys charge real cards, so they need a second, deliberate setting. */
  get liveBillingAllowed() {
    return read("ALLOW_LIVE_BILLING") === "yes";
  },
  get visitorHashSecret() {
    return read("VISITOR_HASH_SECRET") || read("SUPABASE_SECRET_KEY");
  },
};
