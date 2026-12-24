import type { Metadata } from "next";
import Link from "next/link";
import { FinalCta, Wrap } from "@/components/site/chrome";

export const metadata: Metadata = {
  title: "Features",
  description:
    "Column matching, order checks, purchasing lists, production worksheets, packing slips, bag labels and personalization lists for custom apparel orders.",
  alternates: { canonical: "/features" },
};

const GROUPS: { title: string; intro: string; items: [string, string][] }[] = [
  {
    title: "Reading your spreadsheet",
    intro: "Built for sheets that people actually send you.",
    items: [
      [
        "Four layouts",
        "One item per row, size grids, several products per person, and team rosters. The layout is picked for you and you can change it.",
      ],
      [
        "Titles, blank rows and totals",
        "Skipped, and listed in the report so nothing disappears quietly.",
      ],
      [
        "Size and color spellings",
        "“XXL”, “2X” and “2XL” are one size. “Navy” and “navy blue” stay apart until you say they're the same.",
      ],
      [
        "Import templates",
        "Save a column setup once and it's applied when the same layout comes back.",
      ],
    ],
  },
  {
    title: "Checking the order",
    intro: "Errors stop an export. Warnings ask. Notes tell you what was cleaned up.",
    items: [
      ["Missing or unreadable values", "No size, a quantity of “one”, or half a shirt."],
      ["Repeats", "The same person ordering the same thing twice, whether it's a mistake or not."],
      ["Jersey numbers", "Two players with one number on the same team."],
      [
        "Totals that don't add up",
        "The sheet's own totals are compared with the lines above them.",
      ],
      [
        "Edit in place",
        "Fix one line or many at once, with undo. The original value stays on record.",
      ],
    ],
  },
  {
    title: "Making the paperwork",
    intro: "Every document is built from the same approved lines.",
    items: [
      ["Purchasing list", "Blanks by brand, style, color and size, as a grid or a list."],
      [
        "Production worksheets",
        "A job for each design, method and location, with checkboxes, notes and a place to sign off.",
      ],
      ["Packing slips", "One for each customer, household, team, department or pickup spot."],
      [
        "Bag labels",
        "Avery Letter and A4 sheets, 4 × 6 thermal labels or your own size. An optional QR code holds only the slip number.",
      ],
      ["Personalization list", "Names and numbers for each garment, exactly as entered."],
      [
        "Discrepancy report",
        "Open problems, accepted warnings and corrections, to send back to the organizer.",
      ],
    ],
  },
  {
    title: "Running the shop",
    intro: "Enough to keep track of jobs, without a full shop system.",
    items: [
      ["Dashboard", "What's due, what needs attention and what's in production."],
      ["Your details", "Add your logo, contact details and a packing slip message."],
      ["Teammates", "Share orders with up to 10 people on Business."],
      ["Your data", "Download everything, delete an order, or delete your account yourself."],
    ],
  },
];

export default function Page() {
  return (
    <>
      <Wrap className="pt-14">
        <h1 className="max-w-3xl text-4xl font-semibold tracking-tight">
          From the order sheet to the last bag
        </h1>
        <p className="text-muted-foreground mt-3 max-w-2xl text-lg">
          What OrderFold does today. To see it working,{" "}
          <Link href="/demo" className="text-primary underline underline-offset-2">
            open a sample order
          </Link>
          .
        </p>
        {GROUPS.map((group) => (
          <section
            key={group.title}
            className="mt-16 grid gap-6 border-t pt-8 lg:grid-cols-[1fr_2fr]"
          >
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">{group.title}</h2>
              <p className="text-muted-foreground mt-2">{group.intro}</p>
            </div>
            <dl className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
              {group.items.map(([title, text]) => (
                <div key={title}>
                  <dt className="font-medium">{title}</dt>
                  <dd className="text-muted-foreground mt-1">{text}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </Wrap>
      <FinalCta />
    </>
  );
}
