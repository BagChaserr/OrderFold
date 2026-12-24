import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Wordmark } from "@/components/brand";
import { Notice } from "@/components/ui/misc";
import { IS_LOCAL } from "@/lib/mode";

export const metadata: Metadata = { robots: { index: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center px-4 py-10 sm:py-16">
      <Link href="/" aria-label="OrderFold home">
        <Wordmark />
      </Link>
      <main id="main" className="mt-10 w-full max-w-sm">
        {IS_LOCAL ? (
          <Notice title="Accounts are off in local mode">
            Every feature works without one, and orders stay in this browser.{" "}
            <Link href="/dashboard" className="text-primary underline">
              Go to the dashboard
            </Link>
          </Notice>
        ) : (
          <Suspense fallback={<div className="h-80" />}>{children}</Suspense>
        )}
      </main>
    </div>
  );
}
