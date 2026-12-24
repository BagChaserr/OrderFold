import "server-only";
import Stripe from "stripe";
import type { PlanId } from "@/core/billing/plans";
import { SITE_URL } from "@/lib/mode";
import { env } from "./env";
import { HttpError, logFailure } from "./http";
import { adminClient } from "./supabase";

export type PaidPlan = Exclude<PlanId, "free">;

const isLive = (key: string) => /^(sk|rk)_live_/.test(key);

export function billingReady(): boolean {
  const { stripeSecret, stripeWebhookSecret, stripePrices, liveBillingAllowed } = env;
  return (
    Boolean(stripeSecret && stripeWebhookSecret) &&
    Object.values(stripePrices).every(Boolean) &&
    (!isLive(stripeSecret) || liveBillingAllowed)
  );
}

let client: { key: string; stripe: Stripe } | null = null;

export function stripeClient(): Stripe {
  if (!billingReady()) throw new HttpError(503, "Paid plans aren't available yet.");
  const key = env.stripeSecret;
  if (client?.key !== key) {
    // STRIPE_API_HOST points tests at a stand-in server. It is ignored with a live key.
    const host = isLive(key) ? undefined : process.env.STRIPE_API_HOST;
    const url = host ? new URL(host) : null;
    client = {
      key,
      stripe: new Stripe(key, {
        maxNetworkRetries: 2,
        timeout: 20_000,
        ...(url
          ? {
              host: url.hostname,
              port: Number(url.port),
              protocol: url.protocol.replace(":", "") as "http" | "https",
            }
          : {}),
      }),
    };
  }
  return client.stripe;
}

export const priceFor = (plan: PaidPlan): string => env.stripePrices[plan];

export function planForPrice(priceId: string): PaidPlan | null {
  const { starter, professional, business } = env.stripePrices;
  if (!priceId) return null;
  if (priceId === starter) return "starter";
  if (priceId === professional) return "professional";
  if (priceId === business) return "business";
  return null;
}

/** One Stripe customer per workspace. The idempotency key stops two tabs from making two. */
export async function customerFor(
  workspaceId: string,
  email: string,
  existing: string | null,
): Promise<string> {
  if (existing) return existing;
  const customer = await stripeClient().customers.create(
    { email, metadata: { workspace_id: workspaceId } },
    { idempotencyKey: `customer-${workspaceId}` },
  );
  const { error } = await adminClient()
    .from("subscriptions")
    .upsert(
      { workspace_id: workspaceId, stripe_customer_id: customer.id },
      { onConflict: "workspace_id" },
    );
  if (error) throw error;
  return customer.id;
}

const idOf = (value: string | { id: string } | null | undefined): string | null =>
  typeof value === "string" ? value : (value?.id ?? null);

/** Best first. A subscription with another status has ended and can't charge anyone. */
const LIVE_STATUSES = ["active", "trialing", "past_due", "unpaid", "paused", "incomplete"];

/** The customer's subscriptions that still exist, the one that should set the plan first. */
export async function liveSubscriptions(customerId: string): Promise<Stripe.Subscription[]> {
  const { data } = await stripeClient().subscriptions.list({
    customer: customerId,
    status: "all",
    limit: 100,
  });
  return data
    .filter((entry) => LIVE_STATUSES.includes(entry.status))
    .sort(
      (a, b) =>
        LIVE_STATUSES.indexOf(a.status) - LIVE_STATUSES.indexOf(b.status) || b.created - a.created,
    );
}

/**
 * Makes sure a new checkout can't lead to a second subscription: refuses when one exists, and
 * closes checkout pages still open in other tabs.
 */
export async function clearWayForSubscription(customerId: string): Promise<boolean> {
  if ((await liveSubscriptions(customerId)).length > 0) return false;
  const { sessions } = stripeClient().checkout;
  const { data } = await sessions.list({ customer: customerId, status: "open", limit: 100 });
  for (const session of data) {
    if (session.mode === "subscription") await sessions.expire(session.id);
  }
  return true;
}

/**
 * Copies a customer's subscription state from Stripe. It reads everything fresh instead of
 * trusting the event, so events can arrive late, twice or out of order without harm. When two
 * events are handled at once, the one that read Stripe last wins.
 */
async function syncCustomer(customerId: string): Promise<void> {
  const database = adminClient();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const readAt = new Date().toISOString();
    const [subscription, ...others] = await liveSubscriptions(customerId);
    if (others.length > 0)
      // Needs a person: one of them should be cancelled and refunded in Stripe.
      logFailure("billing.sync", { name: "TwoSubscriptions", code: customerId });
    const item = subscription?.items.data[0];
    const plan = subscription ? planForPrice(item?.price.id ?? "") : "free";
    if (!plan) throw new Error("Unknown Stripe price on a subscription");
    const { data: updated, error } = await database
      .from("subscriptions")
      .update({
        stripe_subscription_id: subscription?.id ?? null,
        plan,
        status: subscription?.status ?? "canceled",
        cancel_at_period_end: Boolean(
          subscription && (subscription.cancel_at_period_end || subscription.cancel_at !== null),
        ),
        current_period_end: item ? new Date(item.current_period_end * 1000).toISOString() : null,
        updated_at: readAt,
      })
      .eq("stripe_customer_id", customerId)
      .lt("updated_at", readAt)
      .select("workspace_id");
    if (error) throw error;
    if (updated.length > 0) return;
    const { data: row, error: failed } = await database
      .from("subscriptions")
      .select("workspace_id")
      .eq("stripe_customer_id", customerId)
      .maybeSingle();
    if (failed) throw failed;
    // The account was deleted, so there is nothing to update.
    if (!row) return;
  }
  throw new Error("The subscription kept changing while it was read");
}

async function grantPass(session: Stripe.Checkout.Session): Promise<void> {
  const { order_id: orderId, workspace_id: workspaceId } = session.metadata ?? {};
  if (!orderId || !workspaceId || session.payment_status !== "paid") return;
  const { error } = await adminClient()
    .from("order_passes")
    .upsert(
      { order_id: orderId, workspace_id: workspaceId, stripe_session_id: session.id },
      { onConflict: "order_id", ignoreDuplicates: true },
    );
  if (error) throw error;
}

/** Handles a verified Stripe event. Safe to run more than once for the same event. */
export async function handleStripeEvent(
  event: Stripe.Event,
): Promise<"handled" | "duplicate" | "ignored"> {
  const database = adminClient();
  const { data: seen, error } = await database
    .from("stripe_events")
    .select("id")
    .eq("id", event.id)
    .maybeSingle();
  if (error) throw error;
  if (seen) return "duplicate";

  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const session = event.data.object;
      if (session.mode === "payment") await grantPass(session);
      const customerId = idOf(session.customer);
      if (session.mode === "subscription" && customerId) await syncCustomer(customerId);
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed":
      await syncCustomer(idOf(event.data.object.customer)!);
      break;
    default:
      return "ignored";
  }
  // Recorded only after success, so a failure makes Stripe send the event again.
  const { error: failed } = await database
    .from("stripe_events")
    .upsert({ id: event.id, type: event.type }, { ignoreDuplicates: true });
  if (failed) throw failed;
  return "handled";
}

export const returnUrl = (path: string) => `${SITE_URL}${path}`;
