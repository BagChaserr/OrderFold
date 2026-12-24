"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <EmptyState
      title="This page stopped working"
      action={
        <>
          <Button onClick={reset}>Try again</Button>
          <Button asChild variant="outline">
            <Link href="/orders">Go to orders</Link>
          </Button>
        </>
      }
    >
      Your saved orders aren&apos;t affected. If it happens again, tell us what you were doing.
    </EmptyState>
  );
}
