import { Check } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { formatPrice, ORDER_PASS, PLAN_ORDER, PLANS } from "@/core/billing/plans";
import { IS_LOCAL } from "@/lib/mode";

export function PricingTable() {
  return (
    <div>
      <div className="grid overflow-hidden rounded-lg border md:grid-cols-2 lg:grid-cols-4">
        {PLAN_ORDER.map((id) => {
          const plan = PLANS[id];
          return (
            <section
              key={id}
              aria-labelledby={`plan-${id}`}
              className="-mt-px -ml-px flex flex-col border-t border-l p-6"
            >
              <h3 id={`plan-${id}`} className="font-semibold">
                {plan.name}
              </h3>
              <p className="text-muted-foreground mt-1 text-sm">{plan.tagline}</p>
              <p className="mt-5">
                <span className="text-4xl font-semibold tracking-tight">
                  {formatPrice(plan.price)}
                </span>
                <span className="text-muted-foreground text-sm">
                  {" "}
                  {plan.price === 0 ? "forever" : "a month"}
                </span>
              </p>
              <Button
                asChild
                variant={id === "professional" ? "primary" : "outline"}
                className="mt-5"
              >
                <Link
                  href={
                    id === "free" || IS_LOCAL ? "/orders/new" : "/signup?next=/settings/billing"
                  }
                >
                  {id === "free" ? "Process an order" : `Choose ${plan.name}`}
                </Link>
              </Button>
              <ul className="mt-6 space-y-2.5 text-sm">
                {plan.highlights.map((line) => (
                  <li key={line} className="flex gap-2">
                    <Check className="text-primary mt-0.5 size-4 shrink-0" aria-hidden />
                    {line}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-lg border p-6">
        <div>
          <h3 className="font-semibold">Just one order? {formatPrice(ORDER_PASS.price)}</h3>
          <p className="text-muted-foreground mt-1 max-w-2xl text-sm">
            {ORDER_PASS.highlights.join(". ")}. Buy it from the order&apos;s export screen.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/orders/new">Start with your spreadsheet</Link>
        </Button>
      </div>
    </div>
  );
}
