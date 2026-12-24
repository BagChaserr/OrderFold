export const TOOLS = [
  {
    slug: "t-shirt-size-breakdown-calculator",
    name: "T-shirt size breakdown calculator",
    summary: "Paste a list of sizes and get a count for each one.",
  },
  {
    slug: "shirt-quantity-calculator",
    name: "Shirt quantity calculator",
    summary: "Work out how many shirts to order, with extras, split by size.",
  },
  {
    slug: "jersey-number-duplicate-checker",
    name: "Jersey number duplicate checker",
    summary: "Paste a roster and find numbers used twice on a team.",
  },
  {
    slug: "team-roster-organizer",
    name: "Team roster organizer",
    summary: "Clean up and sort a roster, then download it.",
  },
  {
    slug: "packing-slip-generator",
    name: "Packing slip generator",
    summary: "Fill in a form and print a packing slip.",
  },
  {
    slug: "order-spreadsheet-template",
    name: "Order spreadsheet template",
    summary: "Blank order sheets for Excel and Google Sheets.",
  },
] as const;
export type ToolSlug = (typeof TOOLS)[number]["slug"];

export const GUIDES = [
  { slug: "screen-printing-order-organizer", name: "Screen printing order organizer" },
  { slug: "t-shirt-order-spreadsheet", name: "T-shirt order spreadsheet" },
  { slug: "custom-apparel-order-management", name: "Custom apparel order management" },
  { slug: "team-uniform-order-template", name: "Team uniform order template" },
  { slug: "spirit-wear-order-organizer", name: "Spirit wear order organizer" },
  { slug: "screen-printing-production-worksheet", name: "Screen printing production worksheet" },
  { slug: "shirt-size-breakdown-calculator", name: "Shirt size breakdown" },
  { slug: "custom-clothing-packing-slips", name: "Custom clothing packing slips" },
] as const;
export type GuideSlug = (typeof GUIDES)[number]["slug"];
