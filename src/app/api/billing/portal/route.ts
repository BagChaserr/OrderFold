import { NextResponse } from "next/server";
import { requireAccount } from "@/server/account";
import { returnUrl, stripeClient } from "@/server/billing";
import { HttpError, route } from "@/server/http";

export const POST = route("billing.portal", async () => {
  const { workspace } = await requireAccount();
  if (workspace.role !== "owner")
    throw new HttpError(403, "Only the workspace owner can change billing.");
  if (!workspace.customerId)
    throw new HttpError(400, "There's no billing to manage yet. Choose a plan first.");
  const session = await stripeClient().billingPortal.sessions.create({
    customer: workspace.customerId,
    return_url: returnUrl("/settings/billing"),
  });
  return NextResponse.json({ url: session.url });
});
