import type { Metadata } from "next";
import { Check, Minus } from "lucide-react";
import { FinalCta, Wrap } from "@/components/site/chrome";
import { PricingTable } from "@/components/site/pricing";
import { PLAN_ORDER, PLANS, type PlanLimits } from "@/core/billing/plans";
import { DOC_INFO, DOC_KINDS } from "@/core/documents/types";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "OrderFold is free for small apparel orders. Paid plans start at $9 a month, or pay $4.99 for a single order.",
  alternates: { canonical: "/pricing" },
};

const count = (value: number) => value.toLocaleString("en-US");
const ROWS: [string, (limits: PlanLimits) => string | boolean][] = [
  ["Garments per order", (limits) => count(limits.garmentsPerOrder)],
  ["Orders exported per month", (limits) => count(limits.ordersPerMonth)],
  ["Saved orders", (limits) => count(limits.savedOrders)],
  ...DOC_KINDS.map((kind): [string, (limits: PlanLimits) => boolean] => [
    DOC_INFO[kind].title,
    (limits) => limits.documents.includes(kind),
  ]),
  ["Excel and CSV exports", (limits) => limits.formats.includes("csv")],
  ["Printable web pages", (limits) => limits.formats.includes("html")],
  ["All documents in one ZIP", (limits) => limits.formats.includes("zip")],
  ["Your logo and details on documents", (limits) => limits.branding],
  ["Saved import templates", (limits) => limits.templates],
  ["Bulk order actions", (limits) => limits.bulkActions],
  ["Team members", (limits) => count(limits.members)],
  ["Business profiles", (limits) => count(limits.businessProfiles)],
];

const Cell = ({ value }: { value: string | boolean }) =>
  typeof value === "string" ? (
    value
  ) : value ? (
    <>
      <Check className="text-primary size-4" aria-hidden />
      <span className="sr-only">Included</span>
    </>
  ) : (
    <>
      <Minus className="text-muted-foreground size-4" aria-hidden />
      <span className="sr-only">Not included</span>
    </>
  );

export default function Page() {
  return (
    <>
      <Wrap className="pt-14">
        <h1 className="text-4xl font-semibold tracking-tight">Pricing</h1>
        <p className="text-muted-foreground mt-3 mb-10 max-w-2xl text-lg">
          Review any order for free. You need a plan when an export is larger than Free allows or
          needs more kinds of paperwork.
        </p>
        <PricingTable />
        <h2 className="mt-20 text-2xl font-semibold tracking-tight">Compare plans</h2>
        <div
          className="relative mt-6 overflow-x-auto"
          tabIndex={0}
          role="group"
          aria-label="Plan comparison"
        >
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b">
                <td />
                {PLAN_ORDER.map((id) => (
                  <th key={id} scope="col" className="px-3 py-3 text-left font-semibold">
                    {PLANS[id].name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([label, read]) => (
                <tr key={label} className="border-b">
                  <th scope="row" className="py-3 pr-3 text-left font-normal">
                    {label}
                  </th>
                  {PLAN_ORDER.map((id) => (
                    <td key={id} className="tabular px-3 py-3">
                      <Cell value={read(PLANS[id].limits)} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-muted-foreground mt-5 max-w-[75ch] text-sm">
          Prices are in US dollars. An order counts once a month, however many times you export it.
          Sample orders never count.
        </p>
      </Wrap>
      <FinalCta title="See your own order first. Then decide." />
    </>
  );
}
