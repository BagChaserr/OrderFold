import Link from "next/link";
import { Wordmark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";

export default function NotFound() {
  return (
    <main id="main" className="grid min-h-dvh place-items-center">
      <div className="flex flex-col items-center">
        <Link href="/" aria-label="OrderFold home">
          <Wordmark />
        </Link>
        <EmptyState
          title="This page doesn't exist"
          action={
            <>
              <Button asChild>
                <Link href="/orders">Go to orders</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/">Home</Link>
              </Button>
            </>
          }
        >
          The link may be old, or the address may have a typo.
        </EmptyState>
      </div>
    </main>
  );
}
