import Link from "next/link";
import type { ReactNode } from "react";
import type { GuideSlug, ToolSlug } from "./nav";

interface ToolPage {
  title: string;
  description: string;
  intro: string;
  body: ReactNode;
  guide: GuideSlug;
}

export const TOOL_PAGES: Record<ToolSlug, ToolPage> = {
  "t-shirt-size-breakdown-calculator": {
    title: "T-shirt size breakdown calculator",
    description:
      "Paste a list of shirt sizes and get a count for each one. Reads mixed spellings such as Lg, large and L.",
    intro: "Paste the size column from your sheet. Mixed spellings are counted together.",
    guide: "shirt-size-breakdown-calculator",
    body: (
      <>
        <h2>What it reads</h2>
        <p>
          Letter sizes in any spelling, from XS to 10XL, plus youth, toddler, infant, women&apos;s,
          tall and waist sizes. Youth M and adult M stay separate, because they&apos;re different
          blanks.
        </p>
        <h2>Why “2 XL” isn&apos;t counted</h2>
        <p>
          With a space, it could mean one 2XL or two XLs. A wrong guess puts the wrong shirt in
          someone&apos;s bag, so the calculator asks you to write it as “2XL” or “XL x 2”.
        </p>
      </>
    ),
  },
  "shirt-quantity-calculator": {
    title: "Shirt quantity calculator",
    description:
      "Work out how many shirts to order for a group, with extras for late orders and misprints, split by size.",
    intro: "For when you have to order before everyone has answered.",
    guide: "shirt-size-breakdown-calculator",
    body: (
      <>
        <h2>How the split works</h2>
        <p>
          Extras are rounded up to a whole shirt. The total is then divided by your size
          percentages, and leftover shirts go to the sizes that were closest to getting one more.
          The sizes always add up to the total.
        </p>
        <h2>Choosing the percentages</h2>
        <p>
          Your own past orders beat any average. Paste an old size list into the{" "}
          <Link href="/tools/t-shirt-size-breakdown-calculator">size breakdown calculator</Link> and
          copy its counts into the boxes here. A middle school and a construction crew need very
          different runs.
        </p>
      </>
    ),
  },
  "jersey-number-duplicate-checker": {
    title: "Jersey number duplicate checker",
    description:
      "Paste a team roster and find jersey numbers used by more than one player, with free numbers to offer instead.",
    intro: "Check a roster before anything is printed. Each team is checked separately.",
    guide: "team-uniform-order-template",
    body: (
      <>
        <h2>Leading zeros</h2>
        <p>
          7 and 07 are reported together, since most leagues don&apos;t want both on one team. 0 and
          00 are treated as two numbers. Your league&apos;s rules decide, so check them if you see
          either.
        </p>
        <h2>If your numbers lost their zeros</h2>
        <p>
          Spreadsheets turn 07 into 7 unless the column is formatted as text. In Excel or Google
          Sheets, format the column as plain text first, then type the numbers.
        </p>
      </>
    ),
  },
  "team-roster-organizer": {
    title: "Team roster organizer",
    description:
      "Paste a messy team roster, sort it by number, name or size, and download a clean CSV.",
    intro: "Turns a pasted roster into tidy columns, sorted by team.",
    guide: "team-uniform-order-template",
    body: (
      <>
        <h2>What you can paste</h2>
        <p>
          Cells copied from a spreadsheet work best, with or without column names. Plain lines such
          as “12 Maya Torres” or “Maya Torres, 12, Youth L” work too.
        </p>
        <h2>What stays the same</h2>
        <p>
          Names keep their accents and capitals, and 07 stays 07. Only sizes are standardized, so
          “Youth Medium” becomes YM.
        </p>
      </>
    ),
  },
  "packing-slip-generator": {
    title: "Packing slip generator",
    description:
      "Make a clean packing slip with checkboxes for a custom clothing order and download it as a PDF.",
    intro: "Fill in the form and download a slip with a checkbox for each item.",
    guide: "custom-clothing-packing-slips",
    body: (
      <>
        <h2>One slip, or a whole order</h2>
        <p>
          This form is for a single customer. If their items are already in a spreadsheet with
          everyone else&apos;s, <Link href="/orders/new">upload the spreadsheet</Link> and get a
          slip for each person at once.
        </p>
        <h2>What to leave off</h2>
        <p>
          Prices, unless the customer asked for them. A slip often reaches a parent, a coach or a
          front desk before it reaches the person who ordered.
        </p>
      </>
    ),
  },
  "order-spreadsheet-template": {
    title: "Custom apparel order spreadsheet template",
    description:
      "Free order spreadsheet templates for Excel and Google Sheets: one item per row, a size grid, several products per person, and a team roster.",
    intro: "Four layouts with example rows. Pick the one that matches how you take orders.",
    guide: "t-shirt-order-spreadsheet",
    body: (
      <>
        <h2>Which one to choose</h2>
        <ul>
          <li>
            One item per row suits store exports and mixed orders. It has room for every detail.
          </li>
          <li>The size grid is quickest for a bulk order where nobody needs their own bag.</li>
          <li>Several products per person matches what a sign-up form produces.</li>
          <li>The roster is for uniforms with names and numbers.</li>
        </ul>
        <h2>Using it in Google Sheets</h2>
        <p>
          Download the Excel file, then open Google Sheets and choose File, Import, Upload. The
          numbers column in the roster is already text, so 07 keeps its zero.
        </p>
      </>
    ),
  },
};
