import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { detectHeaderRow, detectImport, matchSizeHeader } from "@/core/build/detect";
import { parseDelimitedText } from "@/core/import/text-table";
import { parseXlsx } from "@/core/import/xlsx";
import { normalizeSize } from "@/core/normalize/sizes";
import { applyFix, updateSettings } from "@/core/order";
import { groupPeople } from "@/core/people";
import { validateOrder } from "@/core/validate/validate";
import { codes, orderFrom, sheet } from "../helpers";

// Cases found by an independent review. Each one used to miscount garments without a warning.

const pieces = (order: ReturnType<typeof orderFrom>) =>
  order.items.reduce((sum, item) => sum + (item.excluded ? 0 : (item.quantity ?? 0)), 0);

describe("stray quotation marks", () => {
  it("doesn't swallow the rows after a quoted word", () => {
    const order = orderFrom(
      'Name,Product,Size,Qty,Notes\nAnn,Tee,M,1,"Rush" order\nBob,Tee,L,2,\nCy,Tee,S,3,ok',
    );
    expect(order.items.map((item) => item.name)).toEqual(["Ann", "Bob", "Cy"]);
    expect(order.items[0]!.notes).toBe('"Rush" order');
    expect(pieces(order)).toBe(6);
  });
  it("reads inch marks in a paste", () => {
    const { rows } = parseDelimitedText('Name\tNotes\nAnn\t"5 inch\nBob\t5" print', "x");
    expect(rows).toHaveLength(3);
  });
  it("refuses a file it can't split safely, and names the row", () => {
    expect(() => parseDelimitedText('a,b\n1,"x, y" z\n2,3', "x")).toThrow(/Row 2/);
  });
  it("still reads properly quoted cells", () => {
    const { rows } = parseDelimitedText('a,b\n"Smith, ""Al""","two\nlines"', "x");
    expect(rows[1]!.map((cell) => cell.text)).toEqual(['Smith, "Al"', "two\nlines"]);
  });
});

describe("total rows", () => {
  const grid = "Team,Color,S,M,L,Price\nLions,Red,1,2,3,$10\nBears,Blue,4,5,6,$10\n";
  it("skips a total row with a money cell", () => {
    const order = orderFrom(`${grid}Total,,5,7,9,$70`);
    expect(pieces(order)).toBe(21);
    expect(order.ledger.at(-1)!.status).toBe("total");
  });
  it.each(["Team Total", "All colors total", "Total pieces"])(
    "skips “%s” when it adds up",
    (label) => {
      const order = orderFrom(`${grid}${label},,5,7,9,`);
      expect(pieces(order)).toBe(21);
    },
  );
  it("asks when a labelled total doesn't add up", () => {
    const order = orderFrom(`${grid}Team Total,,5,7,8,`);
    const issue = validateOrder(order).find((entry) => entry.code === "possible-total")!;
    expect(issue.level).toBe("warning");
    expect(pieces(applyFix(order, issue.fixes[0]!))).toBe(21);
  });
  it("asks about a row with no label that equals the sum above", () => {
    const order = orderFrom(`${grid}Everyone,All,5,7,9,`);
    expect(codes(validateOrder(order))).toContain("possible-total");
  });
  it("leaves ordinary rows alone", () => {
    expect(codes(validateOrder(orderFrom(grid)))).not.toContain("possible-total");
  });
});

describe("sizes with two meanings", () => {
  it.each([
    ["S-M", "S/M"],
    ["L - XL", "L/XL"],
    ["0-3M", "0-3M"],
    ["6-12 months", "6-12M"],
  ])("reads %s as one combined size", (written, size) => {
    expect(normalizeSize(written)).toMatchObject({ size });
    expect(normalizeSize(size).size).toBe(size);
  });
  it.each(["S M", "Youth S-M", "Y S-M", "1-2M", "M XL"])("asks about %s", (written) => {
    expect(normalizeSize(written).system).toBe("unknown");
  });
  it("still reads spaced spellings", () => {
    for (const [written, size] of [
      ["X-Large", "XL"],
      ["XX Large", "2XL"],
      ["Youth X-Small", "YXS"],
      ["2-XL", "2XL"],
    ])
      // prettier-ignore
      expect(normalizeSize(written!).size).toBe(size);
  });
  it("keeps 1X and 1XL headings instead of guessing XL", () => {
    expect(matchSizeHeader("1XL")).toBe("1XL");
    expect(matchSizeHeader("1X")).toBe("1X");
    const order = orderFrom("Product,XL,1X,2X\nTee,1,2,3");
    expect(pieces(order)).toBe(6);
    expect(codes(validateOrder(order))).toContain("unknown-size");
  });
  it("points out a grid column of numbers that isn't a known size", () => {
    const { needsHelp, reasons } = detectImport(
      sheet("Product,S,M,Jumbo\nTee,1,2,3\nHoodie,1,1,1"),
    );
    expect(needsHelp).toBe(true);
    expect(reasons.join()).toContain("Jumbo");
  });
});

describe("heading rows", () => {
  it("doesn't skip a first table when a second one has better headings", () => {
    const text =
      "Name,Size,Qty,\nAnn,M,1,\nBob,L,2,\nCy,S,1,\nName,Size,Qty,Color\nDee,M,4,Red\nEve,L,1,Blue";
    expect(detectHeaderRow(sheet(text))).toBe(0);
  });
  it("still finds headings below a block of order details", () => {
    const text = "Customer,Acme\nPhone,555\n\nName,Product,Size,Qty\nAnn,Tee,M,1";
    expect(detectHeaderRow(sheet(text))).toBe(3);
  });
  it("warns about filled rows above the chosen headings", () => {
    const text = "Name,Product,Size\nAnn,Tee,M\nName,Product,Size\nBob,Tee,L";
    const order = orderFrom(text, (config) => ({ ...config, headerRow: 2 }));
    expect(codes(validateOrder(order))).toContain("rows-above-header");
  });
});

describe("merged cells", () => {
  it("counts a merged quantity once and asks about the rest", async () => {
    const book = new ExcelJS.Workbook();
    const page = book.addWorksheet("Order");
    page.addRows([
      ["Name", "Product", "Size", "Qty"],
      ["Ann", "Tee", "S", 3],
      ["Ann", "Tee", "M", null],
      ["Bob", "Tee", "L", 1],
    ]);
    page.mergeCells("A2:A3");
    page.mergeCells("D2:D3");
    const [first] = await parseXlsx(new Uint8Array(await book.xlsx.writeBuffer()));
    const order = orderFrom(first!);
    expect(order.items.map((item) => item.name)).toEqual(["Ann", "Ann", "Bob"]);
    expect(order.items.map((item) => item.quantity)).toEqual([3, null, 1]);
    expect(codes(validateOrder(order))).toEqual(
      expect.arrayContaining(["merged-cells", "invalid-quantity"]),
    );
  });
});

describe("bulk decisions", () => {
  it("combining undecided names leaves people with different emails apart", () => {
    const order = orderFrom(
      "Name,Email,Product,Size\nJohn,,Tee,M\nJohn,,Hoodie,L\nSam,a@x.com,Tee,M\nSam,b@x.com,Tee,L",
    );
    const issue = validateOrder(order).find((entry) => entry.code === "same-name")!;
    const fixed = applyFix(order, issue.fixes[0]!);
    expect(groupPeople(fixed).recipients.map((person) => person.name)).toEqual([
      "John",
      "Sam",
      "Sam",
    ]);
  });
  it("keeps the personalization rule when product spellings are joined", () => {
    const built = orderFrom("Name,Product,Size,Number\nAnn,Jersey,M,1\nBob,Jersy,L,2");
    const order = updateSettings(built, { personalization: { Jersy: "both" } });
    const merged = applyFix(order, {
      type: "merge-values",
      label: "",
      field: "product",
      from: ["Jersy"],
      to: "Jersey",
    });
    expect(merged.settings.personalization).toEqual({ Jersey: "both" });
  });
});
