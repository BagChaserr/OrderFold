import type { BusinessProfile } from "../types";

export const DOC_KINDS = [
  "summary",
  "purchasing",
  "production",
  "packing",
  "labels",
  "personalization",
  "discrepancy",
] as const;
export type DocKind = (typeof DOC_KINDS)[number];

export const DOC_INFO: Record<DocKind, { title: string; file: string; description: string }> = {
  summary: { title: "Order summary", file: "order-summary", description: "Totals, sizes and the quantity check on one page" },
  purchasing: { title: "Purchasing list", file: "purchasing-list", description: "Exactly how many blanks to buy" },
  production: { title: "Production worksheet", file: "production-worksheet", description: "One job per design, method and location" },
  packing: { title: "Packing slips", file: "packing-slips", description: "One slip per customer with checkboxes" },
  labels: { title: "Bag labels", file: "bag-labels", description: "Sheet or thermal labels, one per customer" },
  personalization: { title: "Personalization list", file: "personalization-list", description: "Names and numbers to print, by garment" },
  discrepancy: { title: "Discrepancy report", file: "discrepancy-report", description: "Open problems, accepted warnings and corrections" },
}; // prettier-ignore

export type PaperSize = "letter" | "a4";

export interface Column {
  label: string;
  align?: "left" | "right" | "center";
  /** Share of the free width. */
  weight?: number;
  /** "check" draws an empty checkbox; "write" leaves room for handwriting. */
  kind?: "text" | "number" | "check" | "write";
  strong?: boolean;
}

export type CellValue = string | number;

export interface TableBlock {
  type: "table";
  columns: Column[];
  rows: CellValue[][];
  foot?: CellValue[];
  caption?: string;
}

export type Block =
  | { type: "heading"; text: string; detail?: string }
  | { type: "facts"; items: [string, string][] }
  | TableBlock
  | { type: "text"; text: string; tone?: "normal" | "strong" | "muted" }
  | { type: "lines"; label: string; count: number };

export interface Section {
  /** Starts a new page. */
  breakBefore: boolean;
  /** Kept on one page when it fits. */
  keepTogether?: boolean;
  letterhead?: { title: string; right: string[] };
  blocks: Block[];
}

export interface DocumentModel {
  kind: DocKind;
  title: string;
  orderName: string;
  facts: [string, string][];
  orientation: "portrait" | "landscape";
  sections: Section[];
  /** Said when a preview shows only part of the document. */
  truncated?: string;
}

/** Flat data for CSV and Excel. */
export interface DataTable {
  name: string;
  columns: { label: string; type: "text" | "number" }[];
  rows: CellValue[][];
}

export type LabelFormatId = "avery-5160" | "avery-5161" | "avery-5163" | "avery-5164" | "avery-l7160" | "avery-l7163" | "thermal-4x6" | "custom"; // prettier-ignore

export interface LabelSettings {
  format: LabelFormatId;
  /** 1-based first label to use on a part-used sheet. */
  startAt: number;
  /** Nudges every label, in inches, for printers that feed off-center. */
  offsetX: number;
  offsetY: number;
  showQr: boolean;
  showItems: boolean;
  custom: {
    width: number;
    height: number;
    columns: number;
    rows: number;
    marginTop: number;
    marginLeft: number;
    gapX: number;
    gapY: number;
  };
}

export const DEFAULT_LABEL_SETTINGS: LabelSettings = {
  format: "avery-5163",
  startAt: 1,
  offsetX: 0,
  offsetY: 0,
  showQr: true,
  showItems: true,
  custom: {
    width: 4,
    height: 3,
    columns: 1,
    rows: 1,
    marginTop: 0,
    marginLeft: 0,
    gapX: 0,
    gapY: 0,
  },
};

export interface RenderOptions {
  paper: PaperSize;
  /** Leaves out shading so it prints cleanly and uses less toner. */
  blackAndWhite: boolean;
  purchasingView: "matrix" | "list";
  slipsPerPage: "one" | "many";
  labels: LabelSettings;
  branding: BusinessProfile | null;
  /** Previews of large orders stop here. Exports never set it. */
  limit?: number;
}

export const DEFAULT_RENDER_OPTIONS: RenderOptions = {
  paper: "letter",
  blackAndWhite: false,
  purchasingView: "matrix",
  slipsPerPage: "one",
  labels: DEFAULT_LABEL_SETTINGS,
  branding: null,
};
