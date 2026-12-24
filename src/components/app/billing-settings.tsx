"use client";

import { useEffect, useState } from "react";
import { startCheckout } from "@/components/billing/upgrade-prompt";
import { Button } from "@/components/ui/button";
import { Badge, Notice } from "@/components/ui/misc";
import { formatPrice, PLAN_ORDER, PLANS, type PlanId } from "@/core/billing/plans";
import { useAccount } from "@/lib/account";
import { track, trackOnce } from "@/lib/analytics";
import { api } from "@/lib/http";
import { useCheckoutReturn } from "@/lib/use-checkout-return";
import { formatNumber } from "@/lib/utils";

function Usage({ label, used, limit }: { label: string; used: number; limit: number }) {
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span>{label}</span>
        <span className="tabular text-muted-foreground">
          {formatNumber(used)} of {formatNumber(limit)}
        </span>
      </div>
      <div className="bg-muted mt-1.5 h-1.5 overflow-hidden rounded-full" aria-hidden>
        <div
          className="bg-primary h-full"
          style={{ width: `${Math.min(100, (used / limit) * 100)}%` }}
        />
      </div>
    </div>
  );
}

const day = (value: string) =>
  new Date(value).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

export function BillingSettings() {
  const { account, refresh } = useAccount();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { plan, usage, subscription, billingReady, workspace } = account;
  const owner = workspace?.role === "owner";
  const paid = plan !== "free";
  // Even one that no longer gives a plan has to be changed or paid in the portal, not bought again.
  const managed = subscription !== null;
  const lapsed = managed && !paid;
  const returned = useCheckoutReturn(paid, refresh);

  useEffect(() => {
    if (returned && paid) trackOnce({ name: "subscription_started", plan });
  }, [returned, paid, plan]);

  const run = async (key: string, work: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try {
      await work();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "That didn't work. Try again.");
      setBusy(null);
    }
  };
  const portal = () =>
    run("portal", async () => {
      const { url } = (await (
        await api("/api/billing/portal", { method: "POST", json: {} })
      ).json()) as { url: string };
      window.location.assign(url);
    });
  const choose = (id: PlanId) => {
    track({ name: "upgrade_clicked", plan: id });
    return run(id, () => startCheckout({ plan: id }));
  };

  return (
    <div className="space-y-8">
      {returned && (
        <Notice
          tone={paid ? "success" : "accent"}
          role="status"
          title={paid ? `You're on ${PLANS[plan].name}` : "Confirming your payment"}
        >
          {paid ? "Your new limits apply now." : "This usually takes a few seconds."}
        </Notice>
      )}
      {!billingReady && (
        <Notice title="Paid plans aren't available yet">
          You can use everything in Free, and every sample order.
        </Notice>
      )}
      {error && (
        <Notice tone="error" role="alert">
          {error}
        </Notice>
      )}
      <section className="grid gap-6 rounded-lg border p-5 sm:grid-cols-2">
        <div>
          <h2 className="flex items-center gap-2 font-semibold">
            {PLANS[plan].name} plan
            {subscription?.status === "past_due" && <Badge tone="error">Payment failed</Badge>}
            {subscription?.status === "trialing" && <Badge tone="accent">Trial</Badge>}
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            {paid ? `${formatPrice(PLANS[plan].price)} a month` : "No charge"}
            {paid &&
              subscription?.currentPeriodEnd &&
              (subscription.cancelAtPeriodEnd
                ? `. Ends ${day(subscription.currentPeriodEnd)}, then you're on Free.`
                : `. Renews ${day(subscription.currentPeriodEnd)}.`)}
          </p>
          {subscription?.status === "past_due" && (
            <p className="mt-2 text-sm">Update your card to keep this plan.</p>
          )}
          {lapsed && (
            <p className="mt-2 text-sm">
              Your subscription is on hold because a payment didn&apos;t go through or it was
              paused. Pay or restart it to get your plan back.
            </p>
          )}
          {managed && owner && (
            <Button
              className="mt-4"
              variant="outline"
              size="sm"
              loading={busy === "portal"}
              onClick={() => void portal()}
            >
              Manage card, invoices or cancellation
            </Button>
          )}
        </div>
        <div className="space-y-4">
          <Usage
            label="Orders exported this month"
            used={usage.ordersThisMonth}
            limit={PLANS[plan].limits.ordersPerMonth}
          />
          <Usage
            label="Saved orders"
            used={usage.savedOrders}
            limit={PLANS[plan].limits.savedOrders}
          />
        </div>
      </section>
      {billingReady && owner && (
        <section>
          <h2 className="mb-3 font-semibold">Change plan</h2>
          <ul className="divide-y rounded-lg border">
            {PLAN_ORDER.filter((id) => id !== "free").map((id) => (
              <li
                key={id}
                className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5"
              >
                <div className="min-w-0 flex-1 basis-64">
                  <p className="text-sm font-medium">
                    {PLANS[id].name}, {formatPrice(PLANS[id].price)} a month
                  </p>
                  <p className="text-muted-foreground text-[13px]">
                    {PLANS[id].highlights.slice(0, 3).join(". ")}.
                  </p>
                </div>
                {id === plan ? (
                  <span className="text-muted-foreground text-sm">Current plan</span>
                ) : (
                  <Button
                    size="sm"
                    variant={
                      PLAN_ORDER.indexOf(id) > PLAN_ORDER.indexOf(plan) ? "primary" : "outline"
                    }
                    loading={busy === id}
                    disabled={busy !== null}
                    onClick={() => void (managed ? portal() : choose(id))}
                  >
                    {PLAN_ORDER.indexOf(id) > PLAN_ORDER.indexOf(plan) ? "Upgrade" : "Switch"}
                    <span className="sr-only"> to {PLANS[id].name}</span>
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {!owner && (
        <p className="text-muted-foreground text-sm">
          Only the workspace owner can change the plan.
        </p>
      )}
    </div>
  );
}
