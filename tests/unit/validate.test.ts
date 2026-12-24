import { describe, expect, it } from "vitest";
import {
  acknowledge,
  applyFix,
  canFinalize,
  editItems,
  finalizeOrder,
  updateSettings,
} from "@/core/order";
import { groupPeople } from "@/core/people";
import { reviewOrder, validateOrder } from "@/core/validate/validate";
import type { Issue, IssueCode, Order } from "@/core/types";
import { codes, orderFrom } from "../helpers";

const find = (order: Order, code: IssueCode): Issue => {
  const issue = validateOrder(order).find((entry) => entry.code === code);
  if (!issue) throw new Error(`No ${code} in ${codes(validateOrder(order)).join(", ")}`);
  return issue;
};
const has = (text: string, code: IssueCode) => codes(validateOrder(orderFrom(text))).includes(code);

describe("errors that block an order", () => {
  it.each<[IssueCode, string]>([
    ["missing-size", "Name,Product,Size\nAnn,Tee,"],
    ["unknown-size", "Name,Product,Size\nAnn,Tee,Medum"],
    ["missing-product", "Name,Product,Size\nAnn,,M"],
    ["missing-quantity", "Name,Product,Size,Qty\nAnn,Tee,M,"],
    ["invalid-quantity", "Name,Product,Size,Qty\nAnn,Tee,M,lots"],
    ["negative-quantity", "Name,Product,Size,Qty\nAnn,Tee,M,-1"],
    ["decimal-quantity", "Name,Product,Size,Qty\nAnn,Tee,M,2.5"],
    ["missing-color", "Name,Product,Size,Color\nAnn,Tee,M,Red\nBo,Tee,M,"],
  ])("%s", (code, text) => {
    const order = orderFrom(text);
    expect(find(order, code).level).toBe("error");
    expect(canFinalize(order).ok).toBe(false);
    expect(() => finalizeOrder(order)).toThrow();
  });

  it("finds nothing wrong with a clean order", () => {
    expect(
      validateOrder(
        orderFrom("Name,Product,Size,Color,Qty,Design\nAnn,Tee,M,Red,1,Logo\nBo,Tee,L,Red,2,Logo"),
      ),
    ).toEqual([]);
  });
});

describe("fixing problems", () => {
  it("applies a suggested size to every matching line and records it", () => {
    const order = orderFrom("Name,Product,Size\nAnn,Tee,2 XL\nBo,Tee,2 XL\nCy,Tee,M");
    const fixed = applyFix(order, find(order, "unknown-size").fixes[0]!);
    expect(fixed.items.map((item) => item.size)).toEqual(["2XL", "2XL", "M"]);
    expect(fixed.changes).toMatchObject([
      { field: "size", from: "2 XL", to: "2XL", source: "bulk", rows: [2, 3] },
    ]);
    expect(fixed.items[0]!.raw.size).toBe("2 XL");
    expect(canFinalize(fixed).ok).toBe(true);
  });
  it("keeps a custom size", () => {
    const order = orderFrom("Name,Product,Size\nAnn,Tee,Jumbo");
    const fixed = applyFix(order, find(order, "unknown-size").fixes[0]!);
    expect(validateOrder(fixed)).toEqual([]);
  });
  it("merges values only after the user agrees", () => {
    const order = orderFrom(
      "Name,Product,Size,Color\nAnn,Tee,M,Navy\nBo,Tee,M,Navy\nCy,Tee,M,Navy Blue",
    );
    expect(order.items[2]!.color).toBe("Navy Blue");
    const fixed = applyFix(order, find(order, "similar-value").fixes[0]!);
    expect(fixed.items[2]!.color).toBe("Navy");
  });
  it("refuses a quantity that isn't a whole number", () => {
    const order = orderFrom("Name,Product,Size\nAnn,Tee,M");
    expect(editItems(order, [order.items[0]!.id], "quantity", "1.5")).toEqual({
      ok: false,
      message: "Type a whole number, 0 or more.",
    });
    expect(editItems(order, [order.items[0]!.id], "quantity", "-1").ok).toBe(false);
  });
  it("leaves excluded lines in the order", () => {
    const order = orderFrom("Name,Product,Size,Qty\nAnn,Tee,M,-1\nBo,Tee,M,1");
    const fixed = applyFix(order, find(order, "negative-quantity").fixes[0]!);
    expect(fixed.items).toHaveLength(2);
    expect(fixed.items[0]).toMatchObject({
      excluded: true,
      excludedReason: "Negative quantity (-1)",
    });
    expect(canFinalize(fixed).ok).toBe(true);
  });
});

describe("repeats", () => {
  const repeated = "Name,Product,Size,Email\nAnn,Tee,M,a@x.com\nAnn,Tee,M,a@x.com";
  it("warns about identical lines but never removes them", () => {
    const order = orderFrom(repeated);
    expect(order.items.every((item) => !item.excluded)).toBe(true);
    expect(find(order, "duplicate-row").level).toBe("warning");
    expect(
      applyFix(order, find(order, "duplicate-row").fixes[0]!).items.map((item) => item.excluded),
    ).toEqual([false, true]);
  });
  it("gives one warning for a form submitted twice", () => {
    const order = orderFrom("Name,Email,Hoodie Size,Shirt Size\nAnn,a@x.com,M,L\nAnn,a@x.com,M,L");
    expect(validateOrder(order).filter((issue) => issue.code === "duplicate-row")).toHaveLength(1);
  });
  it("finds one number used by two players on a team, not across teams", () => {
    expect(has("Player,Team,Jersey Size,Number\nA,Red,M,07\nB,Red,M,07", "duplicate-number")).toBe(
      true,
    );
    expect(has("Player,Team,Jersey Size,Number\nA,Red,M,07\nB,Blue,M,07", "duplicate-number")).toBe(
      false,
    );
    expect(has("Player,Team,Jersey Size,Number\nA,Red,M,07\nB,Red,M,7", "duplicate-number")).toBe(
      false,
    );
  });
  it("asks whether two prints are on one garment", () => {
    const order = orderFrom(
      "Name,Email,Product,Size,Design,Print Location\nAnn,a@x.com,Tee,M,Logo,Left Chest\nAnn,a@x.com,Tee,M,Crest,Full Back",
    );
    const merged = applyFix(order, find(order, "possible-multi-print").fixes[0]!);
    expect(merged.items[0]!.decorations).toHaveLength(2);
    expect(merged.items[1]!.excluded).toBe(true);
  });
});

describe("people", () => {
  const same = "Name,Product,Size\nJohn,Hoodie,XL\nJohn,Tee,M\nSarah,Hoodie,S";
  it("never joins people on a name alone", () => {
    const order = orderFrom(same);
    expect(groupPeople(order).recipients).toHaveLength(3);
    const issue = find(order, "same-name");
    expect(groupPeople(applyFix(order, issue.fixes[0]!)).recipients).toHaveLength(2);
    const separate = applyFix(order, issue.fixes[1]!);
    expect(groupPeople(separate).recipients).toHaveLength(3);
    expect(validateOrder(separate)).toEqual([]);
  });
  it("joins rows that share an email, phone or order ID", () => {
    for (const [header, value] of [
      ["Email", "J@x.com"],
      ["Phone", "(555) 010-1234"],
      ["Order ID", "77"],
    ]) {
      const order = orderFrom(
        `Name,${header},Product,Size\nJohn,${value},Hoodie,XL\njohn,${value!.toLowerCase()},Tee,M`,
      );
      expect(groupPeople(order).recipients, header).toHaveLength(1);
    }
  });
  it("keeps two customers with one name apart", () => {
    const order = orderFrom("Name,Email,Product,Size\nJohn,a@x.com,Tee,M\nJohn,b@x.com,Tee,M");
    expect(groupPeople(order).recipients).toHaveLength(2);
    expect(find(order, "separate-people").level).toBe("info");
    expect(canFinalize(order).ok).toBe(true);
  });
  it("spots two spellings of one customer", () => {
    expect(
      has(
        "Name,Email,Product,Size\nJon Reed,a@x.com,Tee,M\nJohn Reed,a@x.com,Tee,L",
        "similar-people",
      ),
    ).toBe(true);
  });
});

describe("other checks", () => {
  it("compares the spreadsheet's totals with what was read", () => {
    const wrong = orderFrom("Product,Color,S,M,Total\nTee,Red,1,2,3\nTee,Blue,1,1,5\nTotal,,2,3,8");
    expect(
      validateOrder(wrong)
        .filter((issue) => issue.code === "control-total")
        .map((issue) => issue.rows),
    ).toEqual([[3], [4]]);
    const right = orderFrom("Product,Color,S,M,Total\nTee,Red,1,2,3\nTee,Blue,1,1,2\nTotal,,2,3,5");
    expect(validateOrder(right)).toEqual([]);
    expect(right.controlTotals[0]).toMatchObject({ expected: 5, matchedAtImport: true });
  });
  it("warns when most garments have a name and one doesn't", () => {
    const order = orderFrom("Player,Jersey Size,Printed Name\nA,M,AA\nB,M,BB\nC,M,");
    expect(find(order, "missing-personalization").level).toBe("warning");
    expect(
      find(
        updateSettings(order, { personalization: { Jersey: "name" } }),
        "missing-personalization",
      ).level,
    ).toBe("error");
  });
  it("flags one style number on two products", () => {
    expect(
      has("Name,Product,Style Number,Size\nA,Tee,5000,M\nB,Hoodie,5000,M", "conflicting-garment"),
    ).toBe(true);
  });
  it("doesn't call numbered or lettered designs typos", () => {
    const text =
      "Name,Product,Size,Design\nA,Tee,M,Logo A\nB,Tee,M,Logo B\nC,Tee,M,Print 1\nD,Tee,M,Print 2";
    expect(has(text, "similar-value")).toBe(false);
  });
});

describe("accepting warnings", () => {
  const text = "Player,Team,Jersey Size,Number\nA,Red,M,07\nB,Red,M,07";
  it("finalizes once warnings are accepted, and re-opens after an edit", () => {
    const order = orderFrom(text);
    expect(order.status).toBe("needs-review");
    expect(canFinalize(order).reasons).toEqual(["Review 1 warning."]);
    const done = finalizeOrder(
      acknowledge(
        order,
        reviewOrder(order).openWarnings.map((issue) => issue.id),
      ),
    );
    expect(done.status).toBe("ready");
    const edited = editItems(done, [done.items[0]!.id], "size", "L");
    expect(edited.ok && edited.order.finalizedAt).toBeNull();
  });
  it("does not carry an acceptance over to different data", () => {
    const order = orderFrom(`${text}\nC,Red,M,`);
    const accepted = acknowledge(
      order,
      reviewOrder(order).openWarnings.map((issue) => issue.id),
    );
    expect(reviewOrder(accepted).openWarnings).toEqual([]);
    const edited = editItems(accepted, [accepted.items[2]!.id], "number", "07");
    expect(edited.ok && reviewOrder(edited.order).openWarnings).toHaveLength(1);
  });
});
