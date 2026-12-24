"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/misc";
import { importCorrections } from "@/core/documents/build";
import { finalizeOrder } from "@/core/order";
import { useOrder } from "@/lib/order-context";
import { track } from "@/lib/analytics";
import { cn, plural } from "@/lib/utils";
import { IssuesPanel } from "./issues-panel";
import { ItemsGrid } from "./items-grid";

function Counts() {
  const { counts } = useOrder();
  return (
    <section aria-label="Quantity check" className="rounded-lg border">
      <h2 className="border-b px-4 py-3 text-sm font-semibold">Quantity check</h2>
      <dl className="divide-y text-sm">
        {counts.checks.map((check) => (
          <div key={check.label} className="flex items-baseline justify-between gap-4 px-4 py-2">
            <dt className="text-muted-foreground">{check.label}</dt>
            <dd className={cn("tabular font-medium", !check.ok && "text-destructive")}>
              {check.value.toLocaleString("en-US")}
              {!check.ok && (
                <span className="ml-1 text-xs">
                  expected {counts.expected.toLocaleString("en-US")}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {counts.multiPrintGarments > 0 && (
        <p className="text-muted-foreground border-t px-4 py-2.5 text-[13px]">
          {plural(counts.multiPrintGarments, "garment has", "garments have")} more than one print,
          so there are {counts.operations.toLocaleString("en-US")} decorations to apply.
        </p>
      )}
    </section>
  );
}

export function ReviewPage() {
  const { order, review, counts, update } = useOrder();
  const [focusId, setFocusId] = useState<string | null>(null);
  const focus = review.issues.find((issue) => issue.id === focusId) ?? null;
  const corrections = useMemo(() => importCorrections(order), [order]);
  const clear = review.errors.length + review.openWarnings.length === 0 && counts.ok;
  const skipped = order.ledger.filter((entry) =>
    ["total", "before-header", "repeated-header", "no-items"].includes(entry.status),
  ).length;

  return (
    <div className="space-y-5">
      {clear && !order.finalizedAt && (
        <Notice
          tone="success"
          title="This order is ready"
          action={
            <Button
              asChild
              onClick={() => {
                update(finalizeOrder);
                track({ name: "validation_completed" });
              }}
            >
              <Link href={`/orders/${order.id}/summary`}>
                Approve and see documents <ArrowRight />
              </Link>
            </Button>
          }
        >
          Look over the lines below, then approve them. Editing a line later reopens the order.
        </Notice>
      )}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(320px,380px)_minmax(0,1fr)]">
        <div className="space-y-4">
          <IssuesPanel focus={focus} onFocus={(issue) => setFocusId(issue?.id ?? null)} />
          <Counts />
          {corrections.length > 0 && (
            <details className="rounded-lg border">
              <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
                {plural(corrections.length, "spelling", "spellings")} standardized on import
              </summary>
              <ul className="divide-y border-t text-[13px]">
                {corrections.slice(0, 40).map((entry) => (
                  <li
                    key={`${entry.field}${entry.from}${entry.to}`}
                    className="flex justify-between gap-3 px-4 py-2"
                  >
                    <span className="min-w-0 truncate">
                      {entry.from} <span aria-label="became">→</span> {entry.to}
                    </span>
                    <span className="text-muted-foreground shrink-0">
                      {entry.field}, {plural(entry.count, "line")}
                    </span>
                  </li>
                ))}
              </ul>
              {corrections.length > 40 && (
                <p className="text-muted-foreground px-4 py-2 text-[13px]">
                  The discrepancy report lists all of them.
                </p>
              )}
            </details>
          )}
          {skipped > 0 && (
            <p className="text-muted-foreground px-1 text-[13px]">
              {plural(skipped, "spreadsheet row wasn't", "spreadsheet rows weren't")} counted as
              garments, such as titles and totals.{" "}
              <Link
                href={`/orders/${order.id}/report`}
                className="text-primary underline underline-offset-2"
              >
                See them in the report
              </Link>
            </p>
          )}
        </div>
        <ItemsGrid issues={review.issues} focus={focus} onClearFocus={() => setFocusId(null)} />
      </div>
    </div>
  );
}
