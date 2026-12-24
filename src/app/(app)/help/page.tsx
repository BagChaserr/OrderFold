import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/misc";
import { IMPORT_LIMITS } from "@/core/import/limits";

export const metadata: Metadata = {
  title: "Help",
  description: "How to import an apparel order, fix what OrderFold flags and print documents.",
  alternates: { canonical: "/help" },
};

const TOPICS: { id: string; title: string; body: React.ReactNode }[] = [
  {
    id: "files",
    title: "Which files can I upload?",
    body: (
      <>
        <p>
          Excel workbooks (.xlsx), CSV and TSV files, or cells pasted from Excel or Google Sheets.
          In Google Sheets, choose File, Download, then Microsoft Excel or CSV.
        </p>
        <p>
          A file can be up to {IMPORT_LIMITS.maxFileBytes / 1024 / 1024} MB with{" "}
          {IMPORT_LIMITS.maxRows.toLocaleString("en-US")} rows. Older .xls files need to be saved as
          .xlsx first. Password-protected workbooks can&apos;t be read.
        </p>
      </>
    ),
  },
  {
    id: "layouts",
    title: "How should my spreadsheet be laid out?",
    body: (
      <>
        <p>OrderFold reads four layouts, and picks one for you:</p>
        <ul>
          <li>One item per row, with columns such as Name, Product, Color, Size and Quantity.</li>
          <li>A size grid, with a row for each garment and a column for each size.</li>
          <li>Several products per person, with columns such as Hoodie Size and T-Shirt Size.</li>
          <li>A team roster, with Player, Jersey Size, Number and Printed Name.</li>
        </ul>
        <p>
          If it picks the wrong one, change it on the Columns step. The{" "}
          <Link href="/templates">blank spreadsheets</Link> show each layout.
        </p>
      </>
    ),
  },
  {
    id: "issues",
    title: "What do errors, warnings and notes mean?",
    body: (
      <>
        <p>
          An error means the count could be wrong, such as a missing size or an unreadable quantity.
          Fix it, or exclude the row.
        </p>
        <p>
          A warning needs your decision, such as two rows that look the same. Fix it or accept it as
          it is.
        </p>
        <p>
          A note tells you what OrderFold cleaned up, such as “XXL” read as 2XL. It needs nothing
          from you.
        </p>
      </>
    ),
  },
  {
    id: "approve",
    title: "Why do I have to approve an order?",
    body: (
      <p>
        Approving confirms that every count matches: the spreadsheet, the purchasing list, the
        worksheets and the packing slips. If you change anything afterward, approve it again so
        nobody prints an old version.
      </p>
    ),
  },
  {
    id: "same-name",
    title: "Two customers have the same name. What happens?",
    body: (
      <p>
        OrderFold never combines people because of a name alone. It asks whether they&apos;re one
        person or two. A matching email, phone or order number settles it.
      </p>
    ),
  },
  {
    id: "printing",
    title: "How do I print labels so they line up?",
    body: (
      <p>
        Choose your label sheet, then print the PDF at 100% or “Actual size”. “Fit to page” shrinks
        labels and shifts them. Print one page on plain paper and hold it against a label sheet
        first.
      </p>
    ),
  },
  {
    id: "alphabets",
    title: "Why won't some names print in the PDF?",
    body: (
      <p>
        PDFs cover Latin, Greek and Cyrillic letters. For names in other alphabets, OrderFold tells
        you before you export. The printable web page format uses your computer&apos;s fonts, so it
        prints them.
      </p>
    ),
  },
  {
    id: "privacy",
    title: "Where does my customer data go?",
    body: (
      <>
        <p>
          Your spreadsheet is read in your browser, and the original file is never uploaded. Without
          an account, orders stay in your browser. With one, saved orders are stored in your
          workspace, where only you and your team can open them.
        </p>
        <p>
          You can delete an order, clear this browser or delete your account in{" "}
          <Link href="/settings/account">Settings</Link>.
        </p>
      </>
    ),
  },
];

export default function Page() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Help"
        description={
          <>
            Can&apos;t find it here?{" "}
            <Link href="/contact" className="text-primary underline">
              Contact us
            </Link>
            .
          </>
        }
      />
      <div className="divide-y rounded-lg border">
        {TOPICS.map((topic) => (
          <details key={topic.id} id={topic.id} className="group px-4">
            <summary className="cursor-pointer py-3.5 text-sm font-medium">{topic.title}</summary>
            <div className="prose-page pb-4 text-sm">{topic.body}</div>
          </details>
        ))}
      </div>
    </div>
  );
}
