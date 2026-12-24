import type { Metadata } from "next";
import { Suspense } from "react";
import { BillingSettings } from "@/components/app/billing-settings";
import { SignedIn } from "@/components/app/settings";

export const metadata: Metadata = { title: "Plan and billing" };

export default function Page() {
  return (
    <SignedIn what="manage your plan">
      <Suspense>
        <BillingSettings />
      </Suspense>
    </SignedIn>
  );
}
