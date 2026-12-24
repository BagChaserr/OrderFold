import "server-only";
import Stripe from "stripe";
import type { PlanId } from "@/core/billing/plans";
import { SITE_URL } from "@/lib/mode";
import { env } from "./env";
import { HttpError } from "./http";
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

/**
 * Copies a subscription's current state from Stripe. Reading it fresh, instead of trusting the
 * event, means events can arrive late, twice or out of order without harm.
 */
async function syncSubscription(subscriptionId: string): Promise<void> {
  const subscription = await stripeClient().subscriptions.retrieve(subscriptionId);
  const customerId = idOf(subscription.customer)!;
  const item = subscription.items.data[0];
  const plan = planForPrice(item?.price.id ?? "");
  const database = adminClient();
  const { data: row, error } = await database
    .from("subscriptions")
    .select("workspace_id, stripe_subscription_id, status")
    .eq("stripe_customer_id", customerId)
    .maybeSingle();
  if (error) throw error;
  if (!row) return;
  const ended = ["canceled", "incomplete_expired"].includes(subscription.status);
  // An old subscription ending must not switch off the one that replaced it.
  if (ended && row.stripe_subscription_id && row.stripe_subscription_id !== subscription.id) return;
  if (!plan && !ended) throw new Error("Unknown Stripe price on a subscription");
  const { error: failed } = await database
    .from("subscriptions")
    .update({
      stripe_subscription_id: ended ? null : subscription.id,
      plan: ended ? "free" : plan,
      status: subscription.status,
      cancel_at_period_end: subscription.cancel_at_period_end || subscription.cancel_at !== null,
      current_period_end: item ? new Date(item.current_period_end * 1000).toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq("workspace_id", row.workspace_id);
  if (failed) throw failed;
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
      const subscriptionId = idOf(session.subscription);
      if (subscriptionId) await syncSubscription(subscriptionId);
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed":
      await syncSubscription(event.data.object.id);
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
