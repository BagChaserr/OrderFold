"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/misc";
import { formatPrice, ORDER_PASS, PLANS } from "@/core/billing/plans";
import { useAccount } from "@/lib/account";
import { track } from "@/lib/analytics";
import { api, type UpgradeInfo } from "@/lib/http";

export async function startCheckout(body: { plan: string } | { orderId: string }): Promise<void> {
  const { url } = (await (await api("/api/billing/checkout", { json: body })).json()) as {
    url: string;
  };
  window.location.assign(url);
}

export function UpgradePrompt({ info, orderId }: { info: UpgradeInfo; orderId?: string }) {
  const { account } = useAccount();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const plan = info.upgradeTo ? PLANS[info.upgradeTo] : null;
  const go = async (key: string, body: Parameters<typeof startCheckout>[0]) => {
    track({ name: "upgrade_clicked", plan: key });
    setBusy(key);
    setError(null);
    try {
      await startCheckout(body);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Checkout didn't open. Try again.");
      setBusy(null);
    }
  };
  return (
    <Notice tone="accent" role="alert" title={info.message}>
      {plan && <p>{`${plan.name} includes it for ${formatPrice(plan.price)} a month.`}</p>}
      {!plan && !info.passHelps && <p>No plan covers this order. Split it into smaller orders.</p>}
      {error && <p className="text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2 pt-1.5">
        {account.signedIn ? (
          <>
            {plan && (
              <Button
                size="sm"
                loading={busy === plan.id}
                onClick={() => void go(plan.id, { plan: plan.id })}
              >
                Upgrade to {plan.name}
              </Button>
            )}
            {info.passHelps && orderId && (
              <Button
                size="sm"
                variant="outline"
                loading={busy === "order-pass"}
                onClick={() => void go("order-pass", { orderId })}
              >
                Unlock this order for {formatPrice(ORDER_PASS.price)}
              </Button>
            )}
          </>
        ) : (
          <Button size="sm" asChild>
            <Link
              href={`/signup${orderId ? `?next=${encodeURIComponent(`/orders/${orderId}`)}` : ""}`}
            >
              Create an account
            </Link>
          </Button>
        )}
        <Button size="sm" variant="ghost" asChild>
          <Link href="/pricing">Compare plans</Link>
        </Button>
      </div>
    </Notice>
  );
}
