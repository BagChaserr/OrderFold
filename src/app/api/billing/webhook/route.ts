import type Stripe from "stripe";
import { NextResponse } from "next/server";
import { billingReady, handleStripeEvent, stripeClient } from "@/server/billing";
import { env } from "@/server/env";
import { logFailure } from "@/server/http";

/** Stripe calls this. The signature proves who is calling, so it needs no session. */
export async function POST(request: Request) {
  if (!billingReady()) return NextResponse.json({ error: "Billing is off" }, { status: 503 });
  if (Number(request.headers.get("content-length") ?? 0) > 1_000_000)
    return NextResponse.json({ error: "Too large" }, { status: 413 });
  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = stripeClient().webhooks.constructEvent(
      body,
      request.headers.get("stripe-signature") ?? "",
      env.stripeWebhookSecret,
    );
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }
  try {
    return NextResponse.json({ result: await handleStripeEvent(event) });
  } catch (error) {
    logFailure(`webhook.${event.type}`, error);
    // An error status makes Stripe try again later.
    return NextResponse.json({ error: "Not processed" }, { status: 500 });
  }
}
