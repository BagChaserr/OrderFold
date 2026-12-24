import type { Metadata } from "next";
import Link from "next/link";
import { Legal } from "@/components/site/legal";

export const metadata: Metadata = {
  title: "Terms of service",
  description:
    "The terms for using OrderFold: your account, your data, plans, payment and liability.",
  alternates: { canonical: "/terms" },
};

export default function Page() {
  return (
    <Legal title="Terms of service" updated="December 24, 2026">
      <p>
        These terms are between you and Nexovo Software LLC, which runs OrderFold. By using
        OrderFold you agree to them.
      </p>
      <h2>What OrderFold does</h2>
      <p>
        OrderFold reads order spreadsheets and makes production documents from them. It points out
        problems it can detect, and it can&apos;t detect every one. A wrong size that looks like a
        real size, for example, will not be flagged.
      </p>
      <h2>Check before you buy or print</h2>
      <p>
        You&apos;re responsible for reviewing an order before you approve it, and for the garments
        you purchase and decorate. Check quantities, spellings and label alignment on a test sheet
        first.
      </p>
      <h2>Your account</h2>
      <p>
        Keep your password private. You&apos;re responsible for what happens in your workspace,
        including what the people you invite do.
      </p>
      <h2>Your data</h2>
      <p>
        Your orders belong to you. You give us permission to store and process them so we can
        provide the service. Only upload data you&apos;re allowed to use. The{" "}
        <Link href="/privacy">privacy policy</Link> explains the details.
      </p>
      <h2>Fair use</h2>
      <p>
        Don&apos;t try to get into other people&apos;s data, get around plan limits, resell access,
        or overload the service.
      </p>
      <h2>Plans and payment</h2>
      <ul>
        <li>Paid plans renew monthly through Stripe until you cancel.</li>
        <li>
          If you cancel, you keep the plan until the end of the month you paid for. Then your
          workspace moves to Free, and your saved orders stay.
        </li>
        <li>A one-time purchase unlocks one saved order. It doesn&apos;t renew.</li>
        <li>We&apos;ll email you at least 30 days before a price goes up.</li>
      </ul>
      <h2>Ending service</h2>
      <p>
        You can delete your account at any time. We may suspend an account that breaks these terms,
        and we&apos;ll tell you why unless the law prevents it.
      </p>
      <h2>Warranty and liability</h2>
      <p>
        OrderFold is provided as it is, without warranties beyond those the law requires. To the
        extent the law allows, our total liability is limited to what you paid us in the 12 months
        before the claim, and we aren&apos;t liable for indirect losses such as misprinted garments
        or lost profit.
      </p>
      <h2>Governing law</h2>
      <p>To be completed by a lawyer: the governing law and where disputes are settled.</p>
    </Legal>
  );
}
