import type { Metadata } from "next";
import Link from "next/link";
import { Wrap } from "@/components/site/chrome";
import { CONTACT_EMAIL } from "@/lib/mode";

export const metadata: Metadata = {
  title: "Contact",
  description: "How to reach the people who make OrderFold.",
  alternates: { canonical: "/contact" },
};

export default function Page() {
  return (
    <Wrap className="prose-page pt-14">
      <h1 className="mb-6 text-4xl font-semibold tracking-tight">Contact</h1>
      {CONTACT_EMAIL ? (
        <p>
          Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. It reaches the people who
          build OrderFold.
        </p>
      ) : (
        <p>Our support address will be listed here when OrderFold opens.</p>
      )}
      <h2>Before you write</h2>
      <p>
        The <Link href="/help">help page</Link> covers file layouts, label alignment and what each
        warning means.
      </p>
      <h2>Reporting an import problem</h2>
      <p>
        Say what kind of file it is and what you expected. Please don&apos;t send a customer list by
        email. A few made-up rows in the same layout are enough for us to find the problem.
      </p>
      <h2>Security</h2>
      <p>
        If you found a way to see someone else&apos;s data, tell us before telling anyone else, and
        give us time to fix it.
      </p>
    </Wrap>
  );
}
