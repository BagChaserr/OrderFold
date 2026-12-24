import { z } from "zod";
import { DOC_KINDS } from "./documents/types";
import { FIELD_KEYS, type BusinessProfile, type ImportConfig, type Order } from "./types";
import { IMPORT_LIMITS } from "./import/limits";
import { MAX_LINE_QUANTITY } from "./normalize/quantity";

/** Checks everything a browser sends before the server trusts it. */
const text = (max = 500) => z.string().max(max);
const long = text(IMPORT_LIMITS.maxCellLength);
const id = z.string().min(1).max(100);
const row = z.number().int().min(0).max(1_000_000);
const stamp = z.string().max(40);
const day = z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/, "Use a date such as 2026-03-01");

const itemSchema = z.object({
  id,
  sourceRow: row.nullable(),
  sourceColumn: long.nullable(),
  raw: z.record(text(), long),
  name: long, orderRef: long, email: long, phone: long, household: long, team: long, group: long,
  department: long, pickup: long, shipping: long, paid: long, product: long, brand: long, style: long,
  sku: long, color: long, size: long,
  quantity: z.number().int().min(0).max(MAX_LINE_QUANTITY).nullable(),
  decorations: z.array(z.object({ design: long, method: long, location: long })).max(20),
  printedName: long,
  number: long,
  notes: long,
  custom: z.record(long, long),
  excluded: z.boolean(),
  excludedReason: text(),
}); // prettier-ignore

const editable = z.enum([
  "name", "orderRef", "email", "phone", "household", "team", "group", "department", "pickup", "shipping", "paid",
  "product", "brand", "style", "sku", "color", "size", "quantity", "design", "method", "location", "printedName", "number", "notes",
]); // prettier-ignore

const ids = z.array(id).max(IMPORT_LIMITS.maxItems);
const rows = z.array(row).max(IMPORT_LIMITS.maxRows);

const issueSchema = z.object({
  id: text(),
  code: text(60) as unknown as z.ZodType<Order["importIssues"][number]["code"]>,
  level: z.enum(["error", "warning", "info"]),
  title: text(1_000),
  detail: text(2_000),
  itemIds: ids,
  rows,
  field: editable.optional(),
  // Import issues never carry fixes, so none are accepted from outside.
  fixes: z.array(z.never()).max(0),
});

const layout = z.enum(["rows", "matrix", "multi", "roster"]);
const sameName = z.enum(["combine", "separate"]);

export const orderSchema = z.object({
  id: z.uuid(),
  schemaVersion: z.literal(1),
  name: z.string().trim().min(1, "Give the order a name").max(200),
  customer: text(200),
  orderDate: day,
  dueDate: day,
  status: z.enum([
    "draft",
    "needs-review",
    "ready",
    "in-production",
    "packing",
    "completed",
    "archived",
  ]),
  isSample: z.boolean(),
  sampleId: text(60).nullable(),
  createdAt: stamp,
  updatedAt: stamp,
  finalizedAt: stamp.nullable(),
  sourceName: text(300),
  layout: layout.nullable(),
  items: z.array(itemSchema).max(IMPORT_LIMITS.maxItems),
  ledger: z
    .array(
      z.object({
        row,
        status: z.enum([
          "imported",
          "no-items",
          "blank",
          "header",
          "before-header",
          "repeated-header",
          "total",
        ]),
        items: row,
        text: text(400),
      }),
    )
    .max(IMPORT_LIMITS.maxRows),
  controlTotals: z
    .array(
      z.object({
        label: long,
        row,
        expected: z.number(),
        matchedAtImport: z.boolean(),
        itemIds: ids.nullable(),
      }),
    )
    .max(IMPORT_LIMITS.maxRows),
  changes: z
    .array(
      z.object({
        at: stamp,
        field: text(60),
        from: long,
        to: long,
        source: z.enum(["user", "bulk"]),
        itemIds: ids,
        rows,
      }),
    )
    .max(50_000),
  acknowledged: z.record(text(), stamp),
  importIssues: z.array(issueSchema).max(50),
  settings: z.object({
    customSizes: z.array(text(60)).max(200),
    personalization: z.record(long, z.enum(["none", "name", "number", "both"])),
    sameName: z.enum(["ask", "combine", "separate"]),
    sameNameOverrides: z.record(long, sameName),
    packingGroupBy: z.enum(["none", "household", "team", "department", "group", "pickup"]),
    productionNotes: z.record(long, text(4_000)),
    artworkRefs: z.record(long, text(500)),
  }),
  businessProfileId: z.uuid().nullable(),
});

export const parseOrder = (value: unknown): Order => orderSchema.parse(value) as Order;

const role = z.union([
  z.object({ kind: z.literal("ignore") }),
  z.object({ kind: z.literal("field"), field: z.enum(FIELD_KEYS) }),
  z.object({ kind: z.literal("size"), size: text(60) }),
  z.object({
    kind: z.literal("product"),
    product: text(200),
    attr: z.enum(["size", "quantity", "color", "design"]),
  }),
  z.object({ kind: z.literal("custom"), label: long }),
]);

export const importConfigSchema = z.object({
  layout,
  headerRow: z.number().int().min(-1).max(IMPORT_LIMITS.maxRows),
  columns: z.array(role).max(IMPORT_LIMITS.maxColumns),
  defaults: z
    .object({
      product: text(200),
      color: text(200),
      design: text(200),
      method: text(200),
      location: text(200),
      team: text(200),
    })
    .partial(),
  fillDown: z.array(z.enum(FIELD_KEYS)).max(FIELD_KEYS.length),
  personalizedProducts: z.array(text(200)).max(200).nullable(),
});

export interface ImportTemplate {
  id: string;
  name: string;
  headers: string[];
  config: ImportConfig;
  updatedAt: string;
}

export const templateSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1, "Give the template a name").max(100),
  headers: z.array(long).max(IMPORT_LIMITS.maxColumns),
  config: importConfigSchema,
});

export const MAX_LOGO_BYTES = 300 * 1024;

export const profileSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1, "Type your business name").max(120),
  address: text(300),
  phone: text(50),
  email: z.union([z.literal(""), z.email("Type an email such as orders@example.com").max(200)]),
  website: text(200),
  logo: z
    .string()
    .max(Math.ceil((MAX_LOGO_BYTES * 4) / 3) + 100, "The logo is too large")
    .regex(/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/, "Use a PNG or JPEG logo")
    .nullable(),
  packingMessage: text(400),
  isDefault: z.boolean(),
}) satisfies z.ZodType<BusinessProfile>;

const measure = z.number().min(-1).max(30);

export const renderOptionsSchema = z.object({
  paper: z.enum(["letter", "a4"]),
  blackAndWhite: z.boolean(),
  purchasingView: z.enum(["matrix", "list"]),
  slipsPerPage: z.enum(["one", "many"]),
  labels: z.object({
    format: z.enum([
      "avery-5160",
      "avery-5161",
      "avery-5163",
      "avery-5164",
      "avery-l7160",
      "avery-l7163",
      "thermal-4x6",
      "custom",
    ]),
    startAt: z.number().int().min(1).max(300),
    offsetX: measure,
    offsetY: measure,
    showQr: z.boolean(),
    showItems: z.boolean(),
    custom: z.object({
      width: measure,
      height: measure,
      columns: z.number().int().min(1).max(10),
      rows: z.number().int().min(1).max(30),
      marginTop: measure,
      marginLeft: measure,
      gapX: measure,
      gapY: measure,
    }),
  }),
});

export const exportKindSchema = z.enum([...DOC_KINDS, "all"]);
export const exportFormatSchema = z.enum(["pdf", "xlsx", "csv", "html", "zip"]);
