import { describe, expect, it } from "vitest";
import {
  buildPacking,
  buildPersonalization,
  buildProduction,
  buildPurchasing,
  buildSummary,
} from "@/core/aggregate";
import { applyFix, createOrder, setExcluded, updateSettings } from "@/core/order";
import { reconcile } from "@/core/reconcile";
import { SAMPLES, createSampleOrder, rowsToSheet } from "@/core/samples";
import { validateOrder } from "@/core/validate/validate";
import { detectImport } from "@/core/build/detect";
import { orderFrom, random } from "../helpers";

const people =
  "Order ID,Name,Product,Brand,Style Number,Size,Color,Qty,Design,Team\n1,Ann,Tee,Gildan,5000,M,Red,2,Logo,A\n1,Ann,Hoodie,Gildan,18500,M,Red,1,Logo,A\n2,Bo,Tee,Gildan,5000,L,Red,3,Logo,B\n3,Cy,Tee,Bella,3001,M,Red,1,Crest,B";

describe("purchasing", () => {
  it("adds up by brand, style, product, color and size", () => {
    const { garments, lines, total } = buildPurchasing(orderFrom(people));
    expect(total).toBe(7);
    expect(
      garments.map((garment) => [garment.product, garment.brand, garment.style, garment.total]),
    ).toEqual([
      ["Hoodie", "Gildan", "18500", 1],
      ["Tee", "Bella", "3001", 1],
      ["Tee", "Gildan", "5000", 5],
    ]);
    expect(lines.at(-1)).toEqual({
      brand: "Gildan",
      style: "5000",
      product: "Tee",
      color: "Red",
      size: "L",
      quantity: 3,
    });
  });
});

describe("production", () => {
  const multi =
    "Name,Product,Size,Qty,Design,Decoration Method,Print Location,Design 2,Method 2,Location 2\nAnn,Tee,M,2,Logo,DTF,Left Chest,Crest,DTF,Full Back\nBo,Tee,L,3,Logo,DTF,Left Chest,,,\nCy,Tee,L,1,,,,,,";
  it("counts garments once and decorations every time", () => {
    const order = orderFrom(multi);
    const production = buildProduction(order);
    expect(production).toMatchObject({
      garments: 6,
      operations: 7,
      multiPrintGarments: 2,
      undecorated: 1,
    });
    expect(production.jobs.map((job) => [job.design, job.location, job.pieces])).toEqual([
      ["Crest", "Full Back", 2],
      ["Logo", "Left Chest", 5],
      ["", "", 1],
    ]);
    expect(reconcile(order)).toMatchObject({ ok: true, expected: 6, operations: 7 });
  });
});

describe("packing", () => {
  it("makes one slip per person", () => {
    const slips = buildPacking(orderFrom(people));
    expect(
      slips.map((slip) => [slip.sequence, slip.recipient, slip.pieces, slip.orderRefs]),
    ).toEqual([
      [1, "Ann", 3, ["1"]],
      [2, "Bo", 3, ["2"]],
      [3, "Cy", 1, ["3"]],
    ]);
  });
  it("can pack by team without losing anyone", () => {
    const order = updateSettings(orderFrom(`${people}\n4,Di,Tee,Gildan,5000,S,Red,1,Logo,`), {
      packingGroupBy: "team",
    });
    expect(buildPacking(order).map((slip) => [slip.recipient, slip.pieces])).toEqual([
      ["A", 3],
      ["B", 4],
      ["Di", 1],
    ]);
    expect(reconcile(order).ok).toBe(true);
  });
  it("gives each slip an opaque code that doesn't change", () => {
    const [slip] = buildPacking(orderFrom(people));
    expect(slip!.code).toMatch(/^OF-[0-9A-V]{4}-[0-9A-V]{4}$/);
    expect(buildPacking(orderFrom(people))[0]!.code).toBe(slip!.code);
  });
  it("keeps garments with no name on their own slip", () => {
    const slips = buildPacking(orderFrom("Name,Product,Size\nAnn,Tee,M\n,Tee,L\n,Tee,S"));
    expect(slips.map((slip) => [slip.named, slip.pieces])).toEqual([
      [true, 1],
      [false, 2],
    ]);
  });
});

it("lists personalized garments in size order with exact text", () => {
  const [group] = buildPersonalization(
    orderFrom("Player,Jersey Size,Number,Printed Name\nA,L,07,McBRIDE\nB,S,00,MARÍN\nC,M,,"),
  );
  expect(group!.items.map((item) => [item.size, item.number, item.printedName])).toEqual([
    ["S", "00", "MARÍN"],
    ["L", "07", "McBRIDE"],
  ]);
});

it("reconciles every sample and accounts for every row", () => {
  for (const sample of SAMPLES) {
    const order = createSampleOrder(sample);
    expect(reconcile(order).ok, sample.id).toBe(true);
    expect(order.ledger, sample.id).toHaveLength(sample.rows.length);
    expect(validateOrder(order).length > 0, sample.id).toBe(sample.problems !== null);
  }
});

it("matches the corporate sample's own total", () => {
  const order = createSampleOrder(SAMPLES.find((sample) => sample.id === "corporate")!);
  expect(buildSummary(order)).toMatchObject({ garments: 170, recipients: 0, errors: 0 });
});

describe("random orders", () => {
  const sizes = ["S", "Medium", "XXL", "YM", "2 XL", "?", "", "LT", "One Size"];
  const quantities = ["1", "2", "12", "0", "-1", "1.5", "", "x3"];
  it("always reconciles, whatever the data and edits", () => {
    for (let seed = 1; seed <= 300; seed += 1) {
      const { int, pick, chance } = random(seed);
      const rows = [
        [
          "Name",
          "Email",
          "Product",
          "Size",
          "Color",
          "Qty",
          "Design",
          "Location",
          "Design 2",
          "Location 2",
          "Team",
        ],
      ];
      for (let row = 0; row < 5 + int(60); row += 1) {
        if (chance(0.05)) rows.push(rows[0]!.map(() => ""));
        rows.push([
          chance(0.1) ? "" : pick(["John", "john ", "Zoë", "Ann Lee", "Bo"]),
          chance(0.5) ? "" : pick(["a@x.com", "b@x.com"]),
          pick(["Tee", "T-Shirt", "hoodie", "Hoodie", ""]),
          pick(sizes), pick(["Navy", "navy", "Navy Blue", "", "Red"]), pick(quantities),
          pick(["Logo", "Logo; Crest", "", "Crest"]), pick(["Front", "Front; Back", ""]),
          chance(0.3) ? "Sleeve" : "", chance(0.3) ? "Left Sleeve" : "", pick(["Red", "Blue", ""]),
        ]); // prettier-ignore
      }
      const sheet = rowsToSheet("random", rows);
      const config = { ...detectImport(sheet).config };
      let order = createOrder({ sheet, config, name: "r", sourceName: "r", id: `seed-${seed}` });
      expect(order.ledger).toHaveLength(rows.length);
      // One item per data row: nothing may vanish.
      expect(order.items).toHaveLength(rows.filter((row) => row.some(Boolean)).length - 1);
      const check = (step: string) => {
        const result = reconcile(order);
        const manual = order.items
          .filter((item) => !item.excluded)
          .reduce((sum, item) => sum + Math.max(0, item.quantity ?? 0), 0);
        expect([result.ok, result.expected], `seed ${seed} ${step}`).toEqual([true, manual]);
      };
      check("import");
      for (let step = 0; step < 6; step += 1) {
        const fixes = validateOrder(order).flatMap((issue) => issue.fixes);
        if (fixes.length === 0) break;
        const fix = pick(fixes);
        order = applyFix(order, fix);
        check(fix.type);
      }
      order = setExcluded(order, [pick(order.items).id], true);
      order = updateSettings(order, { packingGroupBy: pick(["none", "team", "pickup"] as const) });
      check("grouping");
    }
  });
});
