/**
 * Canonical data model. Every document, count and export is derived from `Order.items`.
 * Nothing in src/core may import UI, framework or database code.
 */

export const FIELD_KEYS = [
  "name",
  "firstName",
  "lastName",
  "orderRef",
  "email",
  "phone",
  "household",
  "team",
  "group",
  "department",
  "product",
  "brand",
  "style",
  "sku",
  "color",
  "size",
  "quantity",
  "design",
  "method",
  "location",
  "design2",
  "method2",
  "location2",
  "design3",
  "method3",
  "location3",
  "printedName",
  "number",
  "notes",
  "paid",
  "pickup",
  "shipping",
  "rowTotal",
] as const;
export type FieldKey = (typeof FIELD_KEYS)[number];

export type LayoutKind = "rows" | "matrix" | "multi" | "roster";

/** Attributes a "Hoodie Size" / "Hoodie Qty" style column can carry for its product. */
export type ProductAttr = "size" | "quantity" | "color" | "design";

export type ColumnRole =
  | { kind: "ignore" }
  | { kind: "field"; field: FieldKey }
  | { kind: "size"; size: string }
  | { kind: "product"; product: string; attr: ProductAttr }
  | { kind: "custom"; label: string };

export interface RawCell {
  text: string;
  /** The cell held a formula. Only its last saved value is used; formulas are never run. */
  formula?: boolean;
  /** A formula with no saved value, or a spreadsheet error such as #REF!. */
  problem?: "no-saved-value" | "error-value";
  /** Covered by a merged cell, so the text repeats a value written once somewhere else. */
  merged?: boolean;
}

export interface RawSheet {
  name: string;
  /** Rows as displayed. Row 0 is spreadsheet row 1, including blank rows. */
  rows: RawCell[][];
  hidden?: boolean;
}

export interface ParsedFile {
  fileName: string;
  kind: "csv" | "tsv" | "xlsx" | "paste";
  sheets: RawSheet[];
  notes: string[];
}

export interface ImportConfig {
  layout: LayoutKind;
  /** Zero-based header row, or -1 when the sheet has no header row. */
  headerRow: number;
  columns: ColumnRole[];
  /** Used for every row when no column holds the value. Never fills a blank in a mapped column. */
  defaults: Partial<
    Record<"product" | "color" | "design" | "method" | "location" | "team", string>
  >;
  /** Fields where a blank cell means "same as the row above". Only on when the user agrees. */
  fillDown: FieldKey[];
  /** Products that carry the names and numbers. null means all of them. */
  personalizedProducts: string[] | null;
}

export type SizeSystem =
  | "adult"
  | "tall"
  | "womens"
  | "youth"
  | "toddler"
  | "infant"
  | "numeric"
  | "combined"
  | "one-size"
  | "custom"
  | "unknown";

export interface Decoration {
  design: string;
  method: string;
  location: string;
}

export interface OrderItem {
  id: string;
  /** Spreadsheet row number as the user sees it (1-based), or null when added by hand. */
  sourceRow: number | null;
  sourceColumn: string | null;
  /** What the spreadsheet said, before any normalization. Never modified. */
  raw: Record<string, string>;

  name: string;
  orderRef: string;
  email: string;
  phone: string;
  household: string;
  team: string;
  group: string;
  department: string;
  pickup: string;
  shipping: string;
  paid: string;

  product: string;
  brand: string;
  style: string;
  sku: string;
  color: string;
  size: string;
  /** null when the spreadsheet value could not be read as a whole number. */
  quantity: number | null;
  decorations: Decoration[];
  printedName: string;
  number: string;
  notes: string;
  custom: Record<string, string>;

  /** Left out by the user. Stays in the order and in the discrepancy report. */
  excluded: boolean;
  excludedReason: string;
}

export type RowStatus =
  "imported" | "no-items" | "blank" | "header" | "before-header" | "repeated-header" | "total";

/** One entry per spreadsheet row, so no row can disappear without a trace. */
export interface RowLedgerEntry {
  row: number;
  status: RowStatus;
  items: number;
  text: string;
}

/** A correction made in OrderFold. Import normalization is derived from `raw` instead. */
export interface ChangeEntry {
  at: string;
  field: string;
  from: string;
  to: string;
  source: "user" | "bulk";
  itemIds: string[];
  rows: number[];
}

export type OrderStatus =
  "draft" | "needs-review" | "ready" | "in-production" | "packing" | "completed" | "archived";

export type PersonalizationRule = "none" | "name" | "number" | "both";
export type GroupBy = "none" | "household" | "team" | "department" | "group" | "pickup";
export type SameNameRule = "ask" | "combine" | "separate";

export interface OrderSettings {
  customSizes: string[];
  /** Products where every garment needs a printed name and/or number. */
  personalization: Record<string, PersonalizationRule>;
  sameName: SameNameRule;
  /** Overrides per name, keyed by the lowercased name. */
  sameNameOverrides: Record<string, "combine" | "separate">;
  packingGroupBy: GroupBy;
  productionNotes: Record<string, string>;
  artworkRefs: Record<string, string>;
}

/** A total written in the spreadsheet, compared with what was imported. */
export interface ControlTotal {
  label: string;
  row: number;
  expected: number;
  matchedAtImport: boolean;
  /** The items it covers, or null for the whole order. */
  itemIds: string[] | null;
}

export interface Order {
  id: string;
  schemaVersion: 1;
  name: string;
  customer: string;
  orderDate: string;
  dueDate: string;
  status: OrderStatus;
  isSample: boolean;
  sampleId: string | null;
  createdAt: string;
  updatedAt: string;
  finalizedAt: string | null;
  sourceName: string;
  layout: LayoutKind | null;
  items: OrderItem[];
  ledger: RowLedgerEntry[];
  controlTotals: ControlTotal[];
  changes: ChangeEntry[];
  acknowledged: Record<string, string>;
  /** Issues found while reading the file that later edits cannot re-derive. */
  importIssues: Issue[];
  settings: OrderSettings;
  businessProfileId: string | null;
}

export type IssueLevel = "error" | "warning" | "info";

export type IssueCode =
  | "no-items"
  | "missing-size"
  | "unknown-size"
  | "missing-product"
  | "missing-quantity"
  | "invalid-quantity"
  | "negative-quantity"
  | "decimal-quantity"
  | "zero-quantity"
  | "large-quantity"
  | "missing-name"
  | "missing-color"
  | "missing-design"
  | "missing-personalization"
  | "duplicate-row"
  | "same-name"
  | "separate-people"
  | "similar-people"
  | "duplicate-number"
  | "similar-value"
  | "conflicting-garment"
  | "design-mismatch"
  | "possible-multi-print"
  | "row-without-items"
  | "blank-rows"
  | "merged-cells"
  | "rows-above-header"
  | "possible-total"
  | "control-total"
  | "formula-cells"
  | "formula-no-value"
  | "error-value"
  | "adjusted-values";

export type FixAction =
  | { type: "set"; label: string; field: EditableField; value: string; itemIds: string[] }
  | { type: "merge-values"; label: string; field: MergeField; from: string[]; to: string }
  | { type: "add-custom-size"; label: string; size: string }
  | { type: "exclude"; label: string; itemIds: string[]; reason: string }
  | { type: "same-name"; label: string; names: string[]; rule: "combine" | "separate" }
  | { type: "merge-prints"; label: string; itemIds: string[] };

export interface Issue {
  /** Changes whenever the underlying data changes, so an old acknowledgement never carries over. */
  id: string;
  code: IssueCode;
  level: IssueLevel;
  title: string;
  detail: string;
  itemIds: string[];
  rows: number[];
  field?: EditableField;
  fixes: FixAction[];
}

export type MergeField = "product" | "color" | "brand" | "design";

export type EditableField =
  | "name"
  | "orderRef"
  | "email"
  | "phone"
  | "household"
  | "team"
  | "group"
  | "department"
  | "pickup"
  | "shipping"
  | "paid"
  | "product"
  | "brand"
  | "style"
  | "sku"
  | "color"
  | "size"
  | "quantity"
  | "design"
  | "method"
  | "location"
  | "printedName"
  | "number"
  | "notes";

export interface BusinessProfile {
  id: string;
  name: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  /** PNG or JPEG data URL. */
  logo: string | null;
  packingMessage: string;
  isDefault: boolean;
}
