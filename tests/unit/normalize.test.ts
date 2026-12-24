import { describe, expect, it } from "vitest";
import { normalizeColor, similarColors } from "@/core/normalize/colors";
import { parseQuantity } from "@/core/normalize/quantity";
import { compareSizes, normalizeSize } from "@/core/normalize/sizes";
import { editDistance } from "@/core/normalize/text";

const size = (value: string) => normalizeSize(value).size;
const system = (value: string) => normalizeSize(value).system;

describe("sizes", () => {
  it.each([
    ["S", ["Small", "SM", "S", "s", " sm. "]],
    ["M", ["Medium", "MED", "M", "Adult Medium", "Men's M", "AM", "Unisex M"]],
    ["L", ["Large", "LG", "L", "Lrg"]],
    ["XL", ["Extra Large", "X-Large", "XL", "x large", "Adult XL"]],
    ["2XL", ["XXL", "2X", "2XL", "2-XL", "2XLarge", "XX-Large", "AXXL".slice(1)]],
    ["3XL", ["XXXL", "3X", "3xl"]],
    ["XS", ["X-Small", "Extra Small", "xs"]],
    ["YM", ["Youth M", "Youth Medium", "YM", "Y-M", "Kids Medium", "Medium Youth", "youth med"]],
    ["WL", ["Women's Large", "Ladies L", "WL", "Womens LG", "Women’s L"]],
    ["XLT", ["XLT", "XL Tall", "Tall XL"]],
    ["2XLT", ["2XLT", "2XL Tall", "XXLT"]],
    ["LT", ["LT", "Large Tall"]],
    ["One Size", ["OSFA", "One Size", "OS", "one size fits all", "Adjustable"]],
    ["Y10-12", ["Youth 10-12", "Y10-12", "Youth 10/12"]],
    ["4T", ["4T", "Toddler 4"]],
    ["12M", ["12M", "12 months", "12mo"]],
    ["32x34", ["32x34", "32 x 34", "32/34", "W32 L34"]],
    ["S/M", ["S/M", "Small/Medium"]],
  ])("reads %s", (expected, inputs) => {
    for (const input of inputs) expect(size(input), input).toBe(expected);
  });

  it("keeps sizing systems apart", () => {
    expect(new Set(["M", "Youth M", "Women's M", "MT"].map(size)).size).toBe(4);
    expect(["M", "YM", "WM", "MT", "8", "2T", "OSFA"].map(system)).toEqual([
      "adult",
      "youth",
      "womens",
      "tall",
      "numeric",
      "toddler",
      "one-size",
    ]);
  });

  it("asks about sizes with two meanings", () => {
    expect(normalizeSize("2 XL")).toMatchObject({
      system: "unknown",
      size: "2 XL",
      suggestion: "2XL",
    });
    expect(normalizeSize("1XL")).toMatchObject({ system: "unknown", suggestion: "XL" });
    expect(system("M, L")).toBe("unknown");
    expect(system("Medum")).toBe("unknown");
    expect(system("L or XL")).toBe("unknown");
  });

  it("accepts sizes the user defined", () => {
    expect(normalizeSize("jumbo", ["Jumbo"])).toMatchObject({ size: "Jumbo", system: "custom" });
  });

  it("gives the same answer for a size it already normalized", () => {
    for (const value of [
      "YXS",
      "Y2XL",
      "WS",
      "2XLT",
      "One Size",
      "Newborn",
      "18M",
      "5T",
      "Y10-12",
      "W8",
      "W8-10",
      "32x34",
      "L/XL",
      "10XL",
      "2XS",
      "7.5",
    ]) {
      expect(size(value), value).toBe(value);
      expect(system(value), value).not.toBe("unknown");
    }
  });

  it("sorts a size run the way a shop reads it", () => {
    const run = ["2XL", "S", "YL", "XL", "One Size", "M", "YS", "XS", "L", "3XL", "XLT", "WS"];
    expect(run.sort(compareSizes)).toEqual([
      "YS",
      "YL",
      "WS",
      "XS",
      "S",
      "M",
      "L",
      "XL",
      "2XL",
      "3XL",
      "XLT",
      "One Size",
    ]);
  });
});

describe("colors", () => {
  it("standardizes case, spacing and clear abbreviations", () => {
    expect(["black", "BLACK", " Blk ", "heather  grey", "white / black", "Hthr Gray"].map(normalizeColor)).toEqual([
      "Black", "Black", "Black", "Heather Gray", "White/Black", "Heather Gray",
    ]); // prettier-ignore
  });
  it("suggests close names without merging them", () => {
    expect(normalizeColor("Navy Blue")).toBe("Navy Blue");
    expect(similarColors("Navy", "Navy Blue")).toBe(true);
    expect(similarColors("Royal", "Navy")).toBe(false);
    expect(similarColors("Heather Gray", "Sport Gray")).toBe(false);
    expect(similarColors("Blue", "Navy Blue")).toBe(false);
  });
});

describe("quantities", () => {
  it.each([
    ["3", 3], ["3.0", 3], ["1,200", 1200], ["0", 0], [" 12 ", 12],
  ])("reads %j", (input, value) => expect(parseQuantity(input)).toEqual({ value })); // prettier-ignore
  it.each([
    ["", "missing"], ["-2", "negative"], ["(2)", "negative"], ["1.5", "decimal"], ["999999", "large"], ["abc", "invalid"], ["1-2", "invalid"],
  ])("refuses %j", (input, problem) => expect(parseQuantity(input)).toMatchObject({ value: null, problem })); // prettier-ignore
  it("suggests a reading without applying it", () => {
    expect(parseQuantity("2 pcs")).toEqual({ value: null, problem: "invalid", suggestion: 2 });
    expect(parseQuantity("x3")).toEqual({ value: null, problem: "invalid", suggestion: 3 });
    expect(parseQuantity("two")).toEqual({ value: null, problem: "invalid", suggestion: 2 });
  });
});

it("counts swapped letters as one edit", () => {
  expect(editDistance("black", "balck")).toBe(1);
  expect(editDistance("abc", "abcdefgh", 2)).toBe(3);
});
