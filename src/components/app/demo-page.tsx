"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge, Notice, PageHeader } from "@/components/ui/misc";
import { createSampleOrder, SAMPLES, type Sample } from "@/core/samples";
import { useAccount } from "@/lib/account";
import { track } from "@/lib/analytics";

export function DemoPage() {
  const router = useRouter();
  const { repository } = useAccount();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = async (sample: Sample) => {
    setBusy(sample.id);
    setError(null);
    try {
      const order = createSampleOrder(sample);
      await repository.saveOrder(order);
      track({ name: "sample_started", sample: sample.id });
      router.push(`/orders/${order.id}`);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "The sample didn't open. Try again.");
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Try a sample order"
        description="Open one to see what OrderFold catches, then fix it and download every document. No account needed. All of the people and shops are made up."
      />
      {error && (
        <Notice tone="error" role="alert" className="mb-4">
          {error}
        </Notice>
      )}
      <ul className="divide-y rounded-lg border">
        {SAMPLES.map((sample) => (
          <li
            key={sample.id}
            className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-4 sm:flex-nowrap"
          >
            <div className="min-w-0 flex-1 basis-72">
              <h2 className="flex flex-wrap items-center gap-2 font-medium">
                {sample.title} <Badge>{sample.layout}</Badge>
              </h2>
              <p className="text-muted-foreground mt-1 text-sm">{sample.description}</p>
              <p className="mt-1 text-[13px]">
                {sample.problems
                  ? `To fix: ${sample.problems.charAt(0).toLowerCase()}${sample.problems.slice(1)}.`
                  : "Nothing to fix. Go straight to the documents."}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button variant="ghost" size="sm" asChild>
                <Link href={`/orders/new?sample=${sample.id}`}>
                  See the spreadsheet<span className="sr-only">: {sample.title}</span>
                </Link>
              </Button>
              <Button
                size="sm"
                onClick={() => void open(sample)}
                loading={busy === sample.id}
                disabled={busy !== null}
              >
                Open order<span className="sr-only">: {sample.title}</span>{" "}
                {busy !== sample.id && <ArrowRight />}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
