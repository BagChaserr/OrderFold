import type { Metadata } from "next";
import Link from "next/link";
import { Legal } from "@/components/site/legal";
import { CONTACT_EMAIL } from "@/lib/mode";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "What OrderFold collects, where order data goes, and how to delete it.",
  alternates: { canonical: "/privacy" },
};

export default function Page() {
  return (
    <Legal title="Privacy policy" updated="December 24, 2026">
      <p>
        OrderFold is run by Nexovo Software LLC. This page covers what we collect, why, and what you
        can do about it.
      </p>
      <h2>Your spreadsheets</h2>
      <p>
        Your browser reads the file. The original spreadsheet is never uploaded or stored by us.
      </p>
      <ul>
        <li>
          Without an account, orders are stored in your browser. If you export a document, the order
          is sent to our server, turned into the file and discarded.
        </li>
        <li>
          With an account, orders you save are stored in our database, including customer names,
          contact details, sizes and notes that were in your sheet. We make documents from them when
          you ask, and don&apos;t keep the files.
        </li>
        <li>Sample orders stay in your browser.</li>
      </ul>
      <p>We don&apos;t sell order data, use it for advertising, or send it to AI services.</p>
      <h2>Your customers&apos; details</h2>
      <p>
        The people in your spreadsheet are your customers. You decide what to upload, and
        you&apos;re responsible for having the right to use it. We handle it only to provide
        OrderFold to you.
      </p>
      <h2>What else we collect</h2>
      <ul>
        <li>
          Your email address, a protected form of your password, and your business details if you
          add them.
        </li>
        <li>
          Which documents you exported, in what format and how many garments they covered, so plan
          limits work.
        </li>
        <li>
          A scrambled code made from your IP address, if you export without an account, to apply the
          Free limits. It can&apos;t be read as an address, and is cleared after the month ends.
        </li>
        <li>Error records that say what failed and when, without order contents.</li>
      </ul>
      <h2>Cookies</h2>
      <p>
        We use cookies only to keep you logged in. Your theme and print settings are stored in your
        browser.
      </p>
      <h2>Companies that help us</h2>
      <ul>
        <li>Supabase stores accounts and saved orders, and sends login emails.</li>
        <li>Stripe takes payments. Card details go to Stripe and never reach us.</li>
        <li>Our hosting provider runs the website and keeps short-term request logs.</li>
      </ul>
      <h2>Keeping and deleting</h2>
      <p>
        Saved orders stay until you delete them. You can delete an order, download everything, or
        delete your account in <Link href="/settings/account">Settings</Link>. Deleting your account
        removes your login and the workspaces you own right away. Database backups are overwritten
        on our provider&apos;s schedule. Stripe keeps payment records as the law requires.
      </p>
      <h2>Your rights</h2>
      <p>
        Depending on where you live, you may have the right to see, correct, move or delete your
        data, or to object to how it&apos;s used.{" "}
        {CONTACT_EMAIL ? (
          <a href={`mailto:${CONTACT_EMAIL}`}>Email us</a>
        ) : (
          <Link href="/contact">Contact us</Link>
        )}{" "}
        to use them.
      </p>
      <h2>Changes</h2>
      <p>
        If we change this policy in a way that matters, we&apos;ll email account holders before it
        takes effect.
      </p>
    </Legal>
  );
}
