import { describe, expect, it } from "vitest";
import { detectImport, matchField } from "@/core/build/detect";
import { LAYOUT_TEMPLATES } from "@/core/samples/templates";
import { rowsToSheet } from "@/core/samples";
import type { ColumnRole } from "@/core/types";
import { orderFrom, sheet } from "../helpers";

const show = (role: ColumnRole) =>
  role.kind === "field" ? role.field
    : role.kind === "product" ? `${role.product}.${role.attr}`
      : role.kind === "size" ? `size:${role.size}`
        : role.kind === "custom" ? `custom:${role.label}` : "ignore"; // prettier-ignore
const roles = (text: string) => detectImport(sheet(text)).config.columns.map(show);

describe("column names", () => {
  it.each([
    [
      "name",
      ["Name", "Customer", "Buyer", "Full Name", "Recipient", "Parent Name", "CUSTOMER_NAME"],
    ],
    ["product", ["Product", "Item", "Garment", "Shirt", "Apparel"]],
    [
      "size",
      ["Size", "Shirt Size", "Apparel Size", "Garment Size", "What size?", "Size (adult only)"],
    ],
    ["color", ["Color", "Colour", "Shirt Color", "Garment Color"]],
    ["quantity", ["Qty", "Quantity", "Amount", "Count", "Qty."]],
    ["design", ["Design", "Artwork", "Logo", "Print", "Graphic"]],
    ["printedName", ["Player Name", "Back Name", "Custom Text", "Printed Name"]],
    ["number", ["Player Number", "Jersey Number", "Back Number", "Jersey #"]],
    ["orderRef", ["Order ID", "Order #", "Order Number"]],
    ["style", ["Garment Style Number", "Style #"]],
  ])("recognizes %s", (field, headers) => {
    for (const header of headers) expect(matchField(header), header).toBe(field);
  });
});

describe("layouts", () => {
  it("A: one item per row", () => {
    const text = "Name,Product,Size,Color,Quantity,Design\nJohn,Hoodie,XL,Black,2,Logo A";
    expect(detectImport(sheet(text)).config.layout).toBe("rows");
    expect(roles(text)).toEqual(["name", "product", "size", "color", "quantity", "design"]);
  });
  it("B: size matrix", () => {
    const text = "Product,Color,S,M,L,XL,2XL\nT-Shirt,Black,4,8,6,3,2\nHoodie,Navy,2,5,3,1,0";
    expect(detectImport(sheet(text)).config.layout).toBe("matrix");
    expect(roles(text)).toEqual([
      "product",
      "color",
      "size:S",
      "size:M",
      "size:L",
      "size:XL",
      "size:2XL",
    ]);
  });
  it("C: several products per customer", () => {
    const text = "Name,Hoodie Size,Shirt Size,Hat Qty\nJohn,XL,M,2\nSarah,S,S,1";
    expect(detectImport(sheet(text)).config.layout).toBe("multi");
    expect(roles(text)).toEqual(["name", "Hoodie.size", "Shirt.size", "Hat.quantity"]);
  });
  it("D: team roster", () => {
    const text = "Player,Jersey Size,Number,Printed Name\nJohn,XL,07,SMITH\nSarah,M,12,JONES";
    expect(detectImport(sheet(text)).config.layout).toBe("roster");
    expect(roles(text)).toEqual(["name", "Jersey.size", "number", "printedName"]);
  });
  it("reads product names as headers when the cells hold sizes", () => {
    const text = "Name,Hoodie,T-Shirt\nAnn,M,L\nBo,XL,\nCy,,S";
    expect(detectImport(sheet(text)).config.layout).toBe("multi");
    expect(
      orderFrom(text).items.map((item) => `${item.name} ${item.product} ${item.size}`),
    ).toEqual(["Ann Hoodie M", "Ann T-Shirt L", "Bo Hoodie XL", "Cy T-Shirt S"]);
  });
  it("treats Style as the garment only when nothing else names it", () => {
    expect(roles("Name,Style,Size\nAnn,Hoodie,M")).toEqual(["name", "product", "size"]);
    expect(roles("Name,Product,Style,Size\nAnn,Tee,5000,M")).toEqual([
      "name",
      "product",
      "style",
      "size",
    ]);
    expect(roles("Name,Style,Size\nAnn,5000,M\nBo,18500,L")).toEqual(["name", "style", "size"]);
  });
  it("finds the header below title rows", () => {
    const found = detectImport(sheet("Fall Order 2026,,\n,,\nName,Product,Size\nAnn,Tee,M"));
    expect(found.config.headerRow).toBe(2);
    expect(found.needsHelp).toBe(false);
  });
  it("keeps unknown columns instead of dropping them", () => {
    expect(roles("Name,Product,Size,Locker Combo\nAnn,Tee,M,12")).toEqual([
      "name",
      "product",
      "size",
      "custom:Locker Combo",
    ]);
    expect(orderFrom("Name,Product,Size,Locker Combo\nAnn,Tee,M,12").items[0]!.custom).toEqual({
      "Locker Combo": "12",
    });
  });
  it("asks for help with missing headers and repeated column names", () => {
    const bare = detectImport(sheet("Ann,Tee,M\nBo,Tee,L\nCy,Tee,S"));
    expect(bare.config.headerRow).toBe(-1);
    expect(bare.needsHelp).toBe(true);
    const repeated = detectImport(sheet("Name,Product,Size,Size\nAnn,Tee,M,L"));
    expect(repeated.reasons.join()).toContain("More than one column is called “size”");
    expect(orderFrom("Name,Product,Size,Size\nAnn,Tee,M,L").items[0]!.custom).toEqual({
      Size: "L",
    });
  });
  it("detects every downloadable template without help", () => {
    for (const [layout, template] of Object.entries(LAYOUT_TEMPLATES)) {
      const found = detectImport(rowsToSheet(layout, template.rows));
      expect([found.config.layout, found.reasons], layout).toEqual([layout, []]);
    }
  });
});

describe("building items", () => {
  it("turns a matrix into one item per filled cell", () => {
    const order = orderFrom("Product,Color,S,M,L\nTee,Black,4,0,6\nHoodie,Navy,,5,-");
    expect(order.items.map((item) => [item.product, item.size, item.quantity])).toEqual([
      ["Tee", "S", 4],
      ["Tee", "L", 6],
      ["Hoodie", "M", 5],
    ]);
  });
  it("joins first and last names", () => {
    expect(orderFrom("First Name,Last Name,Product,Size\nAnn,Lee,Tee,M").items[0]!.name).toBe(
      "Ann Lee",
    );
  });
  it("keeps jersey numbers as text", () => {
    const order = orderFrom("Player,Jersey Size,Number\nA,M,00\nB,M,01\nC,M,07\nD,M,09\nE,M,7");
    expect(order.items.map((item) => item.number)).toEqual(["00", "01", "07", "09", "7"]);
  });
  it("keeps the original beside the normalized value", () => {
    const [item] = orderFrom("Name,Product,Size,Color,Qty\nAnn,Tee,X-Large,BLK,1.0").items;
    expect([item!.size, item!.color, item!.quantity]).toEqual(["XL", "Black", 1]);
    expect(item!.raw).toMatchObject({ size: "X-Large", color: "BLK", quantity: "1.0" });
  });
  it("supports several decorations from extra columns and split cells", () => {
    const columns = orderFrom(
      "Name,Product,Size,Design,Print Location,Design 2,Location 2\nAnn,Tee,M,Logo,Left Chest,Crest,Full Back",
    );
    expect(columns.items[0]!.decorations).toEqual([
      { design: "Logo", method: "", location: "Left Chest" },
      { design: "Crest", method: "", location: "Full Back" },
    ]);
    const split = orderFrom(
      "Name,Product,Size,Design,Decoration Method,Print Location\nAnn,Tee,M,Logo; Crest,DTF,Left Chest; Full Back",
    );
    expect(split.items[0]!.decorations).toEqual([
      { design: "Logo", method: "DTF", location: "Left Chest" },
      { design: "Crest", method: "DTF", location: "Full Back" },
    ]);
  });
  it("accounts for every spreadsheet row", () => {
    const text =
      "Big Order,,\nName,Product,Qty,Size\nAnn,Tee,1,M\n,,,\nName,Product,Qty,Size\nBo,Tee,2,L\nTotal,,3,";
    const order = orderFrom(text);
    expect(order.ledger.map((entry) => entry.status)).toEqual([
      "before-header",
      "header",
      "imported",
      "blank",
      "repeated-header",
      "imported",
      "total",
    ]);
    expect(order.ledger).toHaveLength(sheet(text).rows.length);
  });
  it("lists a person who ordered nothing instead of dropping them", () => {
    const order = orderFrom("Name,Hoodie Size,Shirt Size\nAnn,M,L\nBo,,");
    expect(order.ledger[2]).toMatchObject({ status: "no-items", row: 3 });
    expect(order.importIssues[0]).toMatchObject({ code: "row-without-items", rows: [3] });
  });
  it("copies a value from the row above only when told to", () => {
    const text = "Name,Product,Size\nAnn,Tee,M\n,Hoodie,M\n,Cap,L\nBo,Tee,L";
    expect(detectImport(sheet(text)).fillDownSuggestion).toEqual(["name"]);
    expect(orderFrom(text).items.map((item) => item.name)).toEqual(["Ann", "", "", "Bo"]);
    expect(
      orderFrom(text, (config) => ({ ...config, fillDown: ["name"] })).items.map(
        (item) => item.name,
      ),
    ).toEqual(["Ann", "Ann", "Ann", "Bo"]);
  });
  it("uses the common spelling when only case or punctuation differs", () => {
    const order = orderFrom("Name,Product,Size\nA,T-Shirt,M\nB,t shirt,M\nC,T-Shirt,M\nD,TSHIRT,M");
    expect(new Set(order.items.map((item) => item.product))).toEqual(new Set(["T-Shirt"]));
    expect(order.items[1]!.raw.product).toBe("t shirt");
  });
  it("puts names and numbers only on the chosen products", () => {
    const text = "Player,Jersey Size,Shorts Size,Number,Printed Name\nAnn,M,M,07,LEE";
    const order = orderFrom(text, (config) => ({ ...config, personalizedProducts: ["Jersey"] }));
    expect(order.items.map((item) => [item.product, item.number, item.printedName])).toEqual([
      ["Jersey", "07", "LEE"],
      ["Shorts", "", ""],
    ]);
  });
});
