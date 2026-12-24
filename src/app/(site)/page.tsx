import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { FinalCta, JsonLd, Wrap } from "@/components/site/chrome";
import { LiveDemo } from "@/components/site/live-demo";
import { PricingTable } from "@/components/site/pricing";
import { Button } from "@/components/ui/button";
import { PLAN_ORDER, PLANS } from "@/core/billing/plans";
import { IMPORT_LIMITS } from "@/core/import/limits";
import { SITE_URL } from "@/lib/mode";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const FAQ: [string, string][] = [
  [
    "Do I have to change how I collect orders?",
    "No. OrderFold reads one item per row, size grids, rosters, and form exports with a column for each product. You confirm what each column means before anything is counted.",
  ],
  [
    "What happens to messy data?",
    "“Lg”, “large” and “L” become one size, and every change is listed in a report. If something could be wrong, such as a missing size or a repeated order, you decide. OrderFold never guesses a quantity.",
  ],
  [
    "Do I need an account?",
    "No. You can process an order and export the Free documents without one. An account saves your orders so you can open them on another computer.",
  ],
  [
    "Is my customer list sent anywhere?",
    "Your spreadsheet is read in your browser and the file itself is never uploaded. If you save an order to an account, or export without one, its rows are sent to OrderFold to do that. They aren't sold or sent to an AI service.",
  ],
  [
    "Will the labels fit my label sheets?",
    "OrderFold has layouts for common Avery Letter and A4 sheets, 4 × 6 thermal labels, and any custom size. You can nudge the print position and start on a part-used sheet.",
  ],
  [
    "Can I cancel?",
    "Yes, at any time from your billing page. You keep the plan until the end of the month you paid for, then move to Free.",
  ],
];

const SAMPLES = [
  { file: "purchasing", title: "Purchasing list", note: "By garment and color, across sizes" },
  { file: "production", title: "Production worksheet", note: "A job for each print and location" },
  { file: "packing", title: "Packing slip", note: "One for each customer" },
  { file: "labels", title: "Bag labels", note: "Numbered to match the slips" },
  {
    file: "personalization",
    title: "Personalization list",
    note: "Names and numbers, spelled as entered",
  },
];

export default function Page() {
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: "OrderFold",
          url: SITE_URL,
          applicationCategory: "BusinessApplication",
          operatingSystem: "Web",
          description:
            "Turns custom apparel order spreadsheets into purchasing lists, production worksheets, packing slips and labels.",
          offers: PLAN_ORDER.map((id) => ({
            "@type": "Offer",
            name: PLANS[id].name,
            price: (PLANS[id].price / 100).toFixed(2),
            priceCurrency: "USD",
          })),
        }}
      />
      <Wrap className="pt-14 sm:pt-20">
        <h1 className="max-w-4xl text-4xl font-semibold tracking-tight sm:text-6xl">
          Turn messy apparel orders into production-ready paperwork.
        </h1>
        <p className="text-muted-foreground mt-5 max-w-2xl text-lg">
          Upload your spreadsheet and generate purchasing lists, production sheets, packing slips,
          and labels in seconds.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link href="/orders/new">Process an Order Free</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/demo">Try a Sample Order</Link>
          </Button>
        </div>
        <div className="mt-12">
          <LiveDemo />
        </div>
      </Wrap>

      <section aria-labelledby="how">
        <Wrap className="mt-24">
          <h2 id="how" className="text-3xl font-semibold tracking-tight">
            How it works
          </h2>
          <ol className="mt-8 grid gap-8 md:grid-cols-3">
            {[
              [
                "Upload the sheet",
                "Drop in Excel, CSV or TSV, or paste cells. OrderFold finds the header row and matches the columns. You check them.",
              ],
              [
                "Settle the questions",
                "Missing sizes, repeated orders and jersey numbers used twice are listed beside the rows they affect. Fix them there.",
              ],
              [
                "Print and pack",
                "Approve the order once the counts agree. Then download one document, or all of them in a ZIP.",
              ],
            ].map(([title, text], index) => (
              <li key={title} className="border-primary border-t-2 pt-4">
                <h3 className="font-semibold">
                  {index + 1}. {title}
                </h3>
                <p className="text-muted-foreground mt-2">{text}</p>
              </li>
            ))}
          </ol>
        </Wrap>
      </section>

      <section aria-labelledby="counts">
        <Wrap className="mt-24 grid gap-10 lg:grid-cols-[1fr_1.3fr]">
          <div>
            <h2 id="counts" className="text-3xl font-semibold tracking-tight">
              One count, on every page
            </h2>
            <p className="text-muted-foreground mt-4">
              The blanks you buy, the shirts you print and the bags you pack all come from the same
              lines. If they ever disagree, OrderFold stops the export and shows you where.
            </p>
            <Button asChild variant="link" className="mt-4 px-0">
              <Link href="/features">See everything it does</Link>
            </Button>
          </div>
          <dl className="divide-y border-y">
            {[
              [
                "A shirt with two prints is still one shirt",
                "It appears in both print jobs, and once on the purchasing list.",
              ],
              [
                "Two people called John Smith stay two people",
                "Unless an email, phone or order number says otherwise, you're asked.",
              ],
              [
                "07 stays 07",
                "Jersey numbers and printed names keep their zeros, accents and capitals.",
              ],
              [
                "Totals rows aren't counted twice",
                "They're recognized, left out, and used to double-check the sum.",
              ],
            ].map(([title, text]) => (
              <div key={title} className="py-4">
                <dt className="font-medium">{title}</dt>
                <dd className="text-muted-foreground mt-1">{text}</dd>
              </div>
            ))}
          </dl>
        </Wrap>
      </section>

      <section aria-labelledby="files">
        <Wrap className="mt-24">
          <h2 id="files" className="text-3xl font-semibold tracking-tight">
            What goes in, what comes out
          </h2>
          <div className="mt-8 grid gap-10 md:grid-cols-2">
            <div>
              <h3 className="font-semibold">Upload</h3>
              <ul className="text-muted-foreground mt-3 space-y-2">
                <li>Excel workbooks (.xlsx), CSV and TSV</li>
                <li>Cells pasted from Excel or Google Sheets</li>
                <li>
                  Up to {IMPORT_LIMITS.maxFileBytes / 1024 / 1024} MB and{" "}
                  {IMPORT_LIMITS.maxRows.toLocaleString("en-US")} rows
                </li>
              </ul>
            </div>
            <div>
              <h3 className="font-semibold">Download</h3>
              <ul className="text-muted-foreground mt-3 space-y-2">
                <li>PDF, on US Letter or A4</li>
                <li>Excel and CSV, to send to a supplier or import elsewhere</li>
                <li>Printable web pages, or a ZIP with everything</li>
              </ul>
            </div>
          </div>
        </Wrap>
      </section>

      <section aria-labelledby="samples">
        <Wrap className="mt-24">
          <h2 id="samples" className="text-3xl font-semibold tracking-tight">
            Sample documents
          </h2>
          <p className="text-muted-foreground mt-3">
            Made by OrderFold from its sample orders. Open one to see the real PDF.
          </p>
          <ul className="mt-8 grid grid-cols-2 gap-x-5 gap-y-8 md:grid-cols-3 lg:grid-cols-5">
            {SAMPLES.map((sample) => (
              <li key={sample.file}>
                <a href={`/samples/${sample.file}.pdf`} className="group block">
                  <span className="block aspect-[85/110] overflow-hidden rounded border bg-white">
                    <Image
                      src={`/samples/${sample.file}.png`}
                      alt={`First page of a sample ${sample.title.toLowerCase()}`}
                      width={935}
                      height={1210}
                      sizes="(min-width: 1024px) 200px, 45vw"
                      className="h-full w-full object-cover object-top"
                    />
                  </span>
                  <span className="mt-3 block text-sm font-medium group-hover:underline">
                    {sample.title} (PDF)
                  </span>
                  <span className="text-muted-foreground block text-[13px]">{sample.note}</span>
                </a>
              </li>
            ))}
          </ul>
        </Wrap>
      </section>

      <section aria-labelledby="pricing">
        <Wrap className="mt-24">
          <h2 id="pricing" className="text-3xl font-semibold tracking-tight">
            Pricing
          </h2>
          <p className="text-muted-foreground mt-3 mb-8">
            Start free. Pay when your orders get bigger.
          </p>
          <PricingTable />
        </Wrap>
      </section>

      <section aria-labelledby="faq">
        <Wrap className="mt-24 grid gap-8 lg:grid-cols-[1fr_2fr]">
          <h2 id="faq" className="text-3xl font-semibold tracking-tight">
            Questions
          </h2>
          <div className="divide-y border-y">
            {FAQ.map(([question, answer]) => (
              <details key={question}>
                <summary className="cursor-pointer py-4 font-medium">{question}</summary>
                <p className="text-muted-foreground max-w-[70ch] pb-5">{answer}</p>
              </details>
            ))}
          </div>
        </Wrap>
      </section>
      <FinalCta />
    </>
  );
}
