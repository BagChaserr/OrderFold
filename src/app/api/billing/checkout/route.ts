import { NextResponse } from "next/server";
import { z } from "zod";
import { ORDER_PASS } from "@/core/billing/plans";
import { requireAccount } from "@/server/account";
import {
  clearWayForSubscription,
  customerFor,
  priceFor,
  returnUrl,
  stripeClient,
} from "@/server/billing";
import { env } from "@/server/env";
import { HttpError, notFound, readJson, route } from "@/server/http";
import { rateLimit } from "@/server/limits";
import { adminClient } from "@/server/supabase";

const bodySchema = z.union([
  z.object({ plan: z.enum(["starter", "professional", "business"]) }),
  z.object({ orderId: z.uuid() }),
]);

export const POST = route("billing.checkout", async (request) => {
  const account = await requireAccount();
  await rateLimit(`checkout:${account.userId}`, 10, 600);
  const body = await readJson(request, bodySchema);
  const stripe = stripeClient();
  const { workspace } = account;
  if (workspace.role !== "owner")
    throw new HttpError(403, "Only the workspace owner can buy a plan. Ask them to upgrade.");

  if ("orderId" in body) {
    const { data: order, error } = await adminClient()
      .from("orders")
      .select("id, garments")
      .eq("id", body.orderId)
      .eq("workspace_id", workspace.id)
      .maybeSingle();
    if (error) throw error;
    if (!order) throw notFound("order");
    if (workspace.passes.includes(order.id))
      throw new HttpError(400, "This order is already unlocked.");
    if (order.garments > ORDER_PASS.garmentsPerOrder)
      throw new HttpError(
        400,
        "This order is too large for a one-time purchase. Business covers it.",
      );
    const customer = await customerFor(workspace.id, account.email, workspace.customerId);
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer,
      line_items: [{ price: env.stripePrices.orderPass, quantity: 1 }],
      metadata: { workspace_id: workspace.id, order_id: order.id },
      success_url: returnUrl(`/orders/${order.id}?checkout=done`),
      cancel_url: returnUrl(`/orders/${order.id}`),
    });
    return NextResponse.json({ url: session.url });
  }

  // A second subscription would charge twice. Plan changes go through the Customer Portal.
  const taken = () =>
    new HttpError(409, "You already have a subscription. Change it from Plan and billing.");
  if (workspace.subscriptionId) throw taken();
  const customer = await customerFor(workspace.id, account.email, workspace.customerId);
  // Stripe may know about a subscription whose webhook hasn't arrived yet.
  if (!(await clearWayForSubscription(customer))) throw taken();
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer,
    line_items: [{ price: priceFor(body.plan), quantity: 1 }],
    metadata: { workspace_id: workspace.id },
    subscription_data: { metadata: { workspace_id: workspace.id } },
    success_url: returnUrl("/settings/billing?checkout=done"),
    cancel_url: returnUrl("/settings/billing"),
  });
  return NextResponse.json({ url: session.url });
});
