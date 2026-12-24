import Link from "next/link";
import type { ReactNode } from "react";
import type { GuideSlug, ToolSlug } from "./nav";

interface GuidePage {
  /** Search result title. */
  title: string;
  description: string;
  heading: string;
  lead: string;
  body: ReactNode;
  tool: ToolSlug;
  /** A real document made from a sample order. */
  sample?: { file: string; caption: string };
}

const Table = ({ head, rows, label }: { head: string[]; rows: string[][]; label: string }) => (
  <div className="relative mb-6 overflow-x-auto" tabIndex={0} role="group" aria-label={label}>
    <table className="w-full min-w-[480px] text-sm">
      <thead>
        <tr>
          {head.map((cell) => (
            <th
              key={cell}
              scope="col"
              className="bg-panel border-b px-3 py-2 text-left font-medium"
            >
              {cell}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={index}>
            {row.map((cell, at) => (
              <td key={at} className="border-b px-3 py-2">
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export const GUIDE_PAGES: Record<GuideSlug, GuidePage> = {
  "screen-printing-order-organizer": {
    title: "Screen printing order organizer",
    description:
      "Organize a screen printing order from a spreadsheet into blanks to buy, print jobs by design and location, and bags to pack.",
    heading: "Organize a screen printing order by what happens next",
    lead: "The same forty shirts need to be bought, printed and bagged. Each step needs the list sorted a different way.",
    tool: "order-spreadsheet-template",
    sample: { file: "production", caption: "A production worksheet from a sample order" },
    body: (
      <>
        <h2>Three sorts of one list</h2>
        <Table
          label="How each step sorts the order"
          head={["Step", "Group by", "Then by"]}
          rows={[
            ["Buying blanks", "Brand, style and garment", "Color, then size"],
            ["Printing", "Design, method and location", "Garment and color, then size"],
            ["Packing", "Customer", "Item"],
          ]}
        />
        <p>
          Sorting by customer first is the usual mistake. It reads well, but the person at the press
          has to add up every navy large by hand, and does it again for the back print.
        </p>
        <h2>Count garments and prints separately</h2>
        <p>
          Twelve hoodies with a front and a back print are twelve blanks and twenty-four
          impressions. If one number is used for both, you&apos;ll either buy twice the hoodies or
          schedule half the press time. Keep a garment count for purchasing and an impressions count
          for each screen setup.
        </p>
        <h2>Settle questions before ordering blanks</h2>
        <p>
          Look for blank sizes, quantities typed as words, and one person listed twice. These take a
          minute to ask about today. After the blanks arrive, each one is a reorder.
        </p>
        <h2>Doing it with OrderFold</h2>
        <p>
          Upload the spreadsheet and all three lists are made from the same lines, so their totals
          agree. <Link href="/demo">Open the embroidery or fraternity sample</Link> to see jobs with
          more than one location.
        </p>
      </>
    ),
  },
  "t-shirt-order-spreadsheet": {
    title: "T-shirt order spreadsheet: columns that prevent mistakes",
    description:
      "Which columns to put in a t-shirt order spreadsheet, how to lay it out, and the formatting mistakes that cause wrong counts.",
    heading: "Set up a t-shirt order spreadsheet that can be counted",
    lead: "Most order mistakes begin as formatting choices: two facts in one cell, or a size typed five ways.",
    tool: "order-spreadsheet-template",
    body: (
      <>
        <h2>The columns you need</h2>
        <Table
          label="Recommended columns"
          head={["Column", "Example", "Why it's separate"]}
          rows={[
            ["Name", "Maya Torres", "One person per row, so a bag has one owner"],
            ["Product", "Tee", "Hoodies and tees are bought separately"],
            ["Color", "Navy", "Kept out of the product name, so it can be totaled"],
            ["Size", "2XL", "One spelling, picked from a list"],
            ["Quantity", "2", "A number only, with no “x” or “pcs”"],
            ["Design", "Otter Crest", "Tells the press which screen"],
            ["Notes", "Pack with sister", "Nothing here should change the count"],
          ]}
        />
        <h2>Make sizes a drop-down</h2>
        <p>
          In Google Sheets choose Data, Data validation. In Excel it&apos;s Data Validation on the
          Data tab. Give it the sizes your blank comes in. This one step removes “Lg”, “large” and
          “L ” as three separate sizes.
        </p>
        <h2>Avoid these</h2>
        <ul>
          <li>“2 XL” with a space. It reads as either one 2XL or two XLs.</li>
          <li>
            Merged cells for a team or class name. Every row under the first is blank when sorted.
          </li>
          <li>A total in the middle of the list. It gets counted as an order.</li>
          <li>Color used as data. “Yellow rows are paid” disappears in a CSV.</li>
        </ul>
        <h2>One row per item, or per person?</h2>
        <p>
          If people order one or two products from a short list, a row per person with a size column
          for each product is easier to fill in. With more variety, use a row per item. OrderFold
          reads both.
        </p>
      </>
    ),
  },
  "custom-apparel-order-management": {
    title: "Custom apparel order management for small shops",
    description:
      "A simple way for a small print or embroidery shop to track custom apparel orders from spreadsheet to pickup without a full shop system.",
    heading: "Manage custom apparel orders without a full shop system",
    lead: "A shop with a few group orders a week needs to know three things about each one: is it settled, is it bought, is it packed.",
    tool: "shirt-quantity-calculator",
    body: (
      <>
        <h2>Five stages are enough</h2>
        <Table
          label="Order stages"
          head={["Stage", "It moves on when"]}
          rows={[
            ["Needs review", "Every size, quantity and repeat has been answered"],
            ["Ready", "The organizer agreed to the totals and blanks are ordered"],
            ["In production", "Every job on the worksheet is signed off"],
            ["Packing", "Every bag matches its slip"],
            ["Completed", "The order was picked up or shipped"],
          ]}
        />
        <h2>Freeze the list before buying</h2>
        <p>
          Pick a cutoff and say it in writing. Late additions go on a new order, even for one shirt.
          Changing a list after blanks are ordered is how purchasing and packing end up with
          different numbers.
        </p>
        <h2>Keep a record of corrections</h2>
        <p>
          When you change “2 XL” to 2XL, note what it said before and who agreed. If a customer says
          the size is wrong, you can see whether it was the sheet, the change or the print.
        </p>
        <h2>When a spreadsheet stops being enough</h2>
        <p>
          Full shop systems handle quotes, invoices, artwork approval and scheduling. If those are
          your problem, you need one of them. If your problem is the hour between receiving a
          spreadsheet and starting work, OrderFold does that part, and it can sit beside whatever
          you use for the rest.
        </p>
      </>
    ),
  },
  "team-uniform-order-template": {
    title: "Team uniform order template with names and numbers",
    description:
      "A roster layout for ordering team uniforms, plus the checks to run on jersey names, numbers and sizes before printing.",
    heading: "A team uniform order template that survives the printer",
    lead: "Numbered jerseys can't go back on the shelf, so a roster deserves a second look before it's sent.",
    tool: "jersey-number-duplicate-checker",
    sample: { file: "personalization", caption: "A personalization list from a sample team order" },
    body: (
      <>
        <h2>The layout</h2>
        <Table
          label="Example roster"
          head={["Player", "Team", "Jersey size", "Number", "Printed name"]}
          rows={[
            ["Caleb Foster", "Hawks 10U", "Youth M", "07", "FOSTER"],
            ["Diego Marin", "Hawks 10U", "Youth M", "12", "MARÍN"],
            ["Coach Lee", "Hawks 10U", "Adult XL", "", "COACH LEE"],
          ]}
        />
        <p>
          Player and printed name are separate on purpose. One is who gets the bag. The other is
          what goes on the back, spelled the way the family wants it.
        </p>
        <h2>Checks before you send it</h2>
        <ol>
          <li>Format the number column as plain text, so 07 doesn&apos;t become 7.</li>
          <li>Look for a number used twice on one team.</li>
          <li>Write “Youth M” or “Adult M”. A plain “M” on a youth team is a coin toss.</li>
          <li>Decide what a blank means. No number for a coach is fine if you say so.</li>
          <li>Send the printed names back to parents for a final look, accents included.</li>
        </ol>
        <h2>For the shop</h2>
        <p>
          Print names and numbers from a list sorted by garment and size, not by player, so each
          blank is picked up once. OrderFold makes that list from the roster.{" "}
          <Link href="/demo">The youth baseball sample</Link> has a repeated number and a missing
          size to find.
        </p>
      </>
    ),
  },
  "spirit-wear-order-organizer": {
    title: "Spirit wear order organizer for schools and boosters",
    description:
      "Turn spirit wear form responses into a size order for the printer and a labeled bag for each student.",
    heading: "Get spirit wear from form responses to labeled bags",
    lead: "A form is easy for parents. What it hands you is a wide sheet with a column for each product and a few surprises.",
    tool: "t-shirt-size-breakdown-calculator",
    sample: { file: "labels", caption: "Bag labels from a sample order" },
    body: (
      <>
        <h2>Why form responses are hard to count</h2>
        <p>
          Each student is one row, with a hoodie size in one column and a shirt size in another. A
          blank means “didn&apos;t order”, or “forgot”. The printer needs the opposite: one line per
          garment, with a count for each size.
        </p>
        <h2>Questions worth asking on the form</h2>
        <ul>
          <li>Size as a list of choices, with youth and adult spelled out.</li>
          <li>“None” as a choice, so a blank always means a mistake.</li>
          <li>Homeroom or pickup spot, because that&apos;s how bags are handed out.</li>
          <li>
            A parent&apos;s email. It&apos;s the best way to tell two students with one name apart.
          </li>
        </ul>
        <h2>Parents who submit twice</h2>
        <p>
          Some want two. Some weren&apos;t sure the first one went through. Never delete repeats
          automatically: sort by email, look at the times, and ask when both answers are the same.
        </p>
        <h2>Hand-out day</h2>
        <p>
          Sort bags by homeroom, then last name. Put the item list on the outside of each bag, so a
          volunteer can answer “is the hat in there?” without opening it.
        </p>
        <p>
          <Link href="/demo">The spirit wear sample</Link> starts from a sheet like this and ends
          with slips and labels sorted by homeroom or pickup spot.
        </p>
      </>
    ),
  },
  "screen-printing-production-worksheet": {
    title: "Screen printing production worksheet: what to include",
    description:
      "What belongs on a screen printing production worksheet, with a printable sample made from a real order layout.",
    heading: "What belongs on a production worksheet",
    lead: "The worksheet is for the person at the press. If they have to walk over and ask, something is missing from it.",
    tool: "order-spreadsheet-template",
    sample: { file: "production", caption: "A sample worksheet with one job per location" },
    body: (
      <>
        <h2>One sheet per setup</h2>
        <p>
          A setup is one design, one method and one location. A left chest and a full back are two
          sheets, even on the same shirt, since they&apos;re two trips through the press.
        </p>
        <h2>The parts</h2>
        <Table
          label="Parts of a production worksheet"
          head={["Part", "What it answers"]}
          rows={[
            ["Design, method and location", "Which screens or hoops, and where"],
            ["Artwork file", "Which version was approved"],
            ["Garment, color and size grid", "What should be in the stack before starting"],
            ["Pieces for this setup", "When to stop"],
            ["Special instructions", "What's different about a few of them"],
            ["Signed, dated, spoiled", "What to reorder, and who to ask"],
          ]}
        />
        <h2>Say when a garment appears twice</h2>
        <p>
          If the hoodies on this sheet also need a back print, write it here. Otherwise they get
          folded and bagged after the first pass.
        </p>
        <h2>Leave customers off</h2>
        <p>
          The press doesn&apos;t need names or emails, except for printed names, which belong on a
          personalization list. Fewer details on the floor is also better for your customers&apos;
          privacy.
        </p>
        <p>
          OrderFold makes a worksheet for each setup in your order, with checkboxes and space for
          shop notes.
        </p>
      </>
    ),
  },
  "shirt-size-breakdown-calculator": {
    title: "Shirt size breakdown: how to plan sizes for a group",
    description:
      "How to work out a shirt size breakdown for a group order, whether you have everyone's sizes or have to estimate.",
    heading: "Work out a shirt size breakdown, with or without everyone's sizes",
    lead: "If you have the sizes, count them. If you don't, borrow the shape of an order you do have.",
    tool: "shirt-quantity-calculator",
    sample: { file: "purchasing", caption: "A purchasing list across sizes, from a sample order" },
    body: (
      <>
        <h2>When you have the list</h2>
        <p>
          Paste it into the{" "}
          <Link href="/tools/t-shirt-size-breakdown-calculator">size breakdown calculator</Link>. It
          puts “Large”, “lg” and “L” together and shows you anything it couldn&apos;t read.
        </p>
        <h2>When you have to estimate</h2>
        <p>
          Start from your own last order for a similar group. Here&apos;s the method with a made-up
          order of 40, scaled to 100 shirts:
        </p>
        <Table
          label="Scaling an old order"
          head={["Size", "Last order (40)", "Share", "New order (100)"]}
          rows={[
            ["S", "6", "15%", "15"],
            ["M", "11", "27.5%", "28"],
            ["L", "12", "30%", "30"],
            ["XL", "8", "20%", "20"],
            ["2XL", "3", "7.5%", "7"],
          ]}
        />
        <p>
          M and 2XL both land on a half. Only one can round up if the total is to stay at 100, so
          the extra shirt goes to the size that sells more.
        </p>
        <h2>Extras</h2>
        <p>
          Order extras in the sizes that would be hardest to fix later. A spare medium might find an
          owner anyway. A missing 3XL may be a separate order from your supplier. Ask your printer
          how many misprints to allow for, since it depends on the garment and the number of colors.
        </p>
        <h2>Watch for larger-size pricing</h2>
        <p>
          Many suppliers charge more from 2XL up. Get the breakdown before you quote, not after.
        </p>
      </>
    ),
  },
  "custom-clothing-packing-slips": {
    title: "Packing slips for custom clothing orders",
    description:
      "What to print on packing slips for custom clothing and group orders, and how to pack so every bag matches its slip.",
    heading: "Packing slips that catch a wrong bag before it leaves",
    lead: "A slip is a checklist for you first, and a receipt for the customer second.",
    tool: "packing-slip-generator",
    sample: { file: "packing", caption: "A packing slip from a sample order" },
    body: (
      <>
        <h2>What to print</h2>
        <ul>
          <li>The customer&apos;s name, large enough to read across a table.</li>
          <li>One line per item with a checkbox, size and color.</li>
          <li>Printed names and numbers, so two youth medium jerseys can&apos;t be swapped.</li>
          <li>The number of pieces. Counting the bag is the fastest check there is.</li>
          <li>“Slip 7 of 32”, so a missing slip gets noticed.</li>
          <li>Where it&apos;s going: a pickup spot, a homeroom or an address.</li>
        </ul>
        <h2>An order of work</h2>
        <ol>
          <li>Lay out finished garments by product, then size.</li>
          <li>Take one slip. Pull each item and check its box as it goes in.</li>
          <li>Count the pieces against the total before closing the bag.</li>
          <li>Put on the label with the same number as the slip.</li>
        </ol>
        <h2>Group orders</h2>
        <p>
          For a school or a team, decide whether a slip covers a person or a household. Siblings are
          easier to hand out together, if the slip still says whose hoodie is whose.
        </p>
        <h2>One slip or two hundred</h2>
        <p>
          For a single order, use the{" "}
          <Link href="/tools/packing-slip-generator">packing slip generator</Link>. If everyone is
          in one spreadsheet, <Link href="/orders/new">OrderFold makes them all at once</Link>, with
          bag labels to match.
        </p>
      </>
    ),
  },
};
