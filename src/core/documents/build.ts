import {
  buildPacking,
  buildPersonalization,
  buildProduction,
  buildPurchasing,
  buildSummary,
} from "../aggregate";
import { EDITABLE_LABELS } from "../build/fields";
import type { ChangeEntry, EditableField, Issue, Order, OrderItem } from "../types";
import { reconcile } from "../reconcile";
import { reviewOrder } from "../validate/validate";
import {
  DOC_INFO,
  type Block,
  type CellValue,
  type Column,
  type DocKind,
  type DocumentModel,
  type RenderOptions,
  type Section,
} from "./types";

export function formatDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return value;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

const number = (value: number) => value.toLocaleString("en-US");
const plural = (value: number, one: string, many: string) =>
  `${number(value)} ${value === 1 ? one : many}`;
const garmentName = (garment: { brand: string; style: string; product: string }) =>
  [garment.brand, garment.style, garment.product || "No product"].filter(Boolean).join(" ");

const MAX_SIZE_COLUMNS = 14;

/** Splits a long size run over several tables so no column is cropped. */
function sizeTables(
  first: Column[],
  sizes: string[],
  rows: { lead: CellValue[]; bySize: Record<string, number>; total: number }[],
): Block[] {
  const chunks: string[][] = [];
  for (let index = 0; index < sizes.length; index += MAX_SIZE_COLUMNS)
    chunks.push(sizes.slice(index, index + MAX_SIZE_COLUMNS));
  return chunks.map((chunk, index): Block => {
    const last = index === chunks.length - 1;
    const sum = (size: string) => rows.reduce((total, row) => total + (row.bySize[size] ?? 0), 0);
    const total = rows.reduce((value, row) => value + row.total, 0);
    return {
      type: "table",
      caption: chunks.length > 1 ? `Sizes, part ${index + 1} of ${chunks.length}` : undefined,
      columns: [
        ...first,
        ...chunk.map((size): Column => ({
          label: size || "No size",
          align: "right",
          kind: "number",
          weight: 0.55,
        })),
        ...(last
          ? [
              {
                label: "Total",
                align: "right",
                kind: "number",
                strong: true,
                weight: 0.7,
              } as Column,
            ]
          : []),
      ],
      rows: rows.map((row) => [
        ...row.lead,
        ...chunk.map((size) => row.bySize[size] || ""),
        ...(last ? [row.total] : []),
      ]),
      foot: [
        "Total",
        ...first.slice(1).map(() => ""),
        ...chunk.map((size) => sum(size) || ""),
        ...(last ? [total] : []),
      ],
    };
  });
}

function baseFacts(order: Order): [string, string][] {
  const facts: [string, string][] = [["Order", order.name]];
  if (order.customer) facts.push(["Customer", order.customer]);
  if (order.dueDate) facts.push(["Due", formatDate(order.dueDate)]);
  return facts;
}

function summaryDoc(order: Order): Section[] {
  const summary = buildSummary(order);
  const check = reconcile(order);
  const list = (title: string, rows: { name: string; quantity: number }[]): Block[] =>
    rows.length === 0
      ? []
      : [
          { type: "heading", text: title },
          {
            type: "table",
            columns: [
              { label: title.replace(/s$/, ""), weight: 4 },
              { label: "Garments", align: "right", kind: "number" },
            ],
            rows: rows.map((row) => [row.name || "Not set", row.quantity]),
          },
        ];
  return [
    {
      breakBefore: false,
      blocks: [
        {
          type: "facts",
          items: [
            ["Total garments", number(summary.garments)],
            ["Recipients", number(summary.recipients)],
            ["Products", number(summary.products.length)],
            ["Designs", number(summary.designs.length)],
            ["Decorations to apply", number(check.operations)],
            ["Order date", formatDate(order.orderDate)],
            ["Status", STATUS_LABELS[order.status]],
            ["Open problems", number(summary.errors + summary.warnings)],
          ],
        },
        {
          type: "heading",
          text: "Quantity check",
          detail: check.ok
            ? "Every document has the same garment count."
            : "The counts don't match.",
        },
        {
          type: "table",
          columns: [
            { label: "Document", weight: 2 },
            { label: "What it counts", weight: 3 },
            { label: "Garments", align: "right", kind: "number" },
            { label: "Result", align: "center" },
          ],
          rows: check.checks.map((row) => [
            row.label,
            row.help,
            row.value,
            row.ok ? "Matches" : "Different",
          ]),
        },
        ...(check.multiPrintGarments > 0
          ? [
              {
                type: "text",
                tone: "muted",
                text: `${plural(check.multiPrintGarments, "garment has", "garments have")} more than one print, so there are ${number(check.operations)} decorations to apply.`,
              } as Block,
            ]
          : []),
        ...list("Products", summary.products),
        ...list("Sizes", summary.sizes),
        ...list("Colors", summary.colors),
        ...list("Designs", summary.designs),
      ],
    },
  ];
}

function purchasingDoc(order: Order, options: RenderOptions): Section[] {
  const { garments, lines, total } = buildPurchasing(order);
  const blocks: Block[] = [
    {
      type: "facts",
      items: [
        ["Garments to buy", number(total)],
        ["Different garments", number(garments.length)],
      ],
    },
  ];
  if (options.purchasingView === "list") {
    blocks.push({
      type: "table",
      columns: [
        { label: "Got it", kind: "check", weight: 0.6 },
        { label: "Brand", weight: 1.4 },
        { label: "Style", weight: 1 },
        { label: "Product", weight: 2 },
        { label: "Color", weight: 1.6 },
        { label: "Size", weight: 0.8 },
        { label: "Quantity", align: "right", kind: "number", strong: true },
      ],
      rows: lines.map((line) => [
        "",
        line.brand,
        line.style,
        line.product,
        line.color || "Not set",
        line.size || "No size",
        line.quantity,
      ]),
      foot: ["", "Total", "", "", "", "", total],
    });
  } else {
    for (const garment of garments) {
      blocks.push({
        type: "heading",
        text: garmentName(garment),
        detail: plural(garment.total, "garment", "garments"),
      });
      blocks.push(
        ...sizeTables(
          [{ label: "Color", weight: 2 }],
          garment.sizes,
          garment.colors.map((color) => ({
            lead: [color.color || "Not set"],
            bySize: color.bySize,
            total: color.total,
          })),
        ),
      );
    }
  }
  return [{ breakBefore: false, blocks }];
}

function productionDoc(order: Order): Section[] {
  const production = buildProduction(order);
  return production.jobs.map((job, index): Section => {
    const blank = !job.design && !job.method && !job.location;
    const artwork = order.settings.artworkRefs[job.design];
    const note = order.settings.productionNotes[job.design || "blank"];
    return {
      breakBefore: index > 0,
      blocks: [
        {
          type: "heading",
          text: `Job ${job.jobNumber} of ${production.jobs.length}: ${blank ? "No decoration" : job.design || "Design not named"}`,
          detail: plural(job.pieces, "piece", "pieces"),
        },
        {
          type: "facts",
          items: [
            ["Method", job.method || (blank ? "None" : "Not set")],
            ["Location", job.location || (blank ? "None" : "Not set")],
            ["Artwork", artwork || "Not set"],
            ...(job.personalized > 0
              ? [
                  [
                    "Names or numbers",
                    `${plural(job.personalized, "piece", "pieces")}, see the personalization list`,
                  ] as [string, string],
                ]
              : []),
          ],
        },
        ...sizeTables(
          [
            { label: "Done", kind: "check", weight: 0.6 },
            { label: "Garment", weight: 2.4 },
            { label: "Color", weight: 1.4 },
          ],
          job.sizes,
          job.rows.map((row) => ({
            lead: ["", garmentName(row), row.color || "Not set"],
            bySize: row.bySize,
            total: row.total,
          })),
        ).map((block) =>
          block.type === "table" && block.foot
            ? { ...block, foot: ["", "Total", "", ...block.foot.slice(3)] }
            : block,
        ),
        ...(note
          ? [
              { type: "heading", text: "Production notes" } as Block,
              { type: "text", text: note } as Block,
            ]
          : []),
        ...(job.notes.length > 0
          ? [
              { type: "heading", text: "Special instructions" } as Block,
              {
                type: "table",
                columns: [
                  { label: "Done", kind: "check", weight: 0.6 },
                  { label: "For", weight: 2.4 },
                  { label: "Qty", align: "right", kind: "number", weight: 0.5 },
                  { label: "Instruction", weight: 4 },
                ],
                rows: job.notes.map((entry) => ["", entry.who, entry.quantity, entry.text]),
              } as Block,
            ]
          : []),
        { type: "lines", label: "Shop notes", count: 3 },
        {
          type: "text",
          tone: "muted",
          text: "Completed by ____________________     Date ____________     Spoiled ________",
        },
      ],
    };
  });
}

const personalizationOf = (item: OrderItem) =>
  [item.printedName, item.number ? `#${item.number}` : ""].filter(Boolean).join("  ");

function packingDoc(
  order: Order,
  options: RenderOptions,
): { sections: Section[]; truncated?: string } {
  const all = buildPacking(order);
  const slips = options.limit ? all.slice(0, options.limit) : all;
  const grouped = order.settings.packingGroupBy !== "none";
  const sections = slips.map((slip, index): Section => {
    const has = {
      color: slip.items.some((item) => item.color),
      personal: slip.items.some((item) => item.printedName || item.number),
      design: slip.items.some((item) => item.decorations.some((part) => part.design)),
    };
    const facts: [string, string][] = [];
    if (slip.groupLabel) facts.push([grouped ? "Grouping" : "Group", slip.groupLabel]);
    if (slip.orderRefs.length > 0)
      facts.push([
        "Order ID",
        slip.orderRefs.slice(0, 12).join(", ") +
          (slip.orderRefs.length > 12 ? ` and ${slip.orderRefs.length - 12} more` : ""),
      ]);
    if (slip.pickup.length > 0) facts.push(["Pickup", slip.pickup.join(", ")]);
    if (slip.shipping.length > 0) facts.push(["Ship to", slip.shipping.join("; ")]);
    if (order.dueDate) facts.push(["Due", formatDate(order.dueDate)]);
    return {
      breakBefore: options.slipsPerPage === "one" && index > 0,
      keepTogether: options.slipsPerPage === "many",
      letterhead: {
        title: slip.named ? slip.recipient : "No name given",
        right: [`Slip ${slip.sequence} of ${all.length}`, slip.code],
      },
      blocks: [
        ...(facts.length > 0 ? [{ type: "facts", items: facts } as Block] : []),
        {
          type: "table",
          columns: [
            { label: "Packed", kind: "check", weight: 0.7 },
            ...(grouped || !slip.named ? [{ label: "For", weight: 1.8 } as Column] : []),
            { label: "Item", weight: 2.2 },
            ...(has.color ? [{ label: "Color", weight: 1.4 } as Column] : []),
            { label: "Size", weight: 0.9 },
            ...(has.design ? [{ label: "Design", weight: 1.8 } as Column] : []),
            ...(has.personal ? [{ label: "Name / number", weight: 1.8 } as Column] : []),
            { label: "Qty", align: "right", kind: "number", strong: true, weight: 0.6 },
          ],
          rows: slip.items.map((item) => [
            "",
            ...(grouped || !slip.named
              ? [item.name || (item.sourceRow ? `Row ${item.sourceRow}` : "Added by hand")]
              : []),
            garmentName(item),
            ...(has.color ? [item.color] : []),
            item.size,
            ...(has.design
              ? [
                  [...new Set(item.decorations.map((part) => part.design).filter(Boolean))].join(
                    " + ",
                  ),
                ]
              : []),
            ...(has.personal ? [personalizationOf(item)] : []),
            item.quantity ?? 0,
          ]),
          foot: [
            "",
            "Total pieces",
            ...Array.from(
              {
                length:
                  Number(grouped || !slip.named) +
                  Number(has.color) +
                  1 +
                  Number(has.design) +
                  Number(has.personal),
              },
              () => "",
            ),
            slip.pieces,
          ],
        },
        ...(slip.items.some((item) => item.notes)
          ? [
              {
                type: "text",
                text: `Notes: ${[...new Set(slip.items.map((item) => item.notes).filter(Boolean))].join("; ")}`,
              } as Block,
            ]
          : []),
        ...(options.branding?.packingMessage
          ? [{ type: "text", tone: "muted", text: options.branding.packingMessage } as Block]
          : []),
      ],
    };
  });
  return {
    sections,
    truncated:
      slips.length < all.length
        ? `This preview shows the first ${slips.length} of ${number(all.length)} slips. Exports include all of them.`
        : undefined,
  };
}

function personalizationDoc(order: Order): Section[] {
  const groups = buildPersonalization(order);
  if (groups.length === 0) {
    return [
      {
        breakBefore: false,
        blocks: [
          { type: "text", text: "No garments in this order have a printed name or number." },
        ],
      },
    ];
  }
  const teams = groups.some((group) => group.items.some((item) => item.team));
  return [
    {
      breakBefore: false,
      blocks: groups.flatMap((group): Block[] => [
        {
          type: "heading",
          text:
            [group.color, group.product || "Garment"].filter(Boolean).join(" ") +
            (group.design ? `, ${group.design}` : ""),
          detail: plural(group.pieces, "piece", "pieces"),
        },
        {
          type: "table",
          columns: [
            { label: "Done", kind: "check", weight: 0.6 },
            { label: "Size", weight: 0.8 },
            { label: "Number", weight: 0.9, strong: true },
            { label: "Printed name", weight: 2, strong: true },
            { label: "Customer", weight: 2 },
            ...(teams ? [{ label: "Team", weight: 1.4 } as Column] : []),
            { label: "Notes", weight: 1.8 },
            { label: "Qty", align: "right", kind: "number", weight: 0.5 },
          ],
          rows: group.items.map((item) => [
            "",
            item.size,
            item.number,
            item.printedName,
            item.name,
            ...(teams ? [item.team] : []),
            item.notes,
            item.quantity ?? 0,
          ]),
        },
      ]),
    },
  ];
}

const rowsText = (rows: number[]): string => {
  if (rows.length === 0) return "";
  const shown = rows.slice(0, 12).join(", ");
  return rows.length > 12 ? `${shown} and ${rows.length - 12} more` : shown;
};

export interface Correction {
  field: string;
  from: string;
  to: string;
  how: string;
  rows: number[];
  count: number;
}

const FIELD_LABEL = (field: string) =>
  EDITABLE_LABELS[field as EditableField] ??
  (field === "included" ? "Included" : field === "line" ? "Line" : field);

/** What the importer standardized. Read back from `raw`, so it can't drift from the data. */
export function importCorrections(order: Order): Correction[] {
  const touched = new Set(
    order.changes.flatMap((change) => change.itemIds.map((id) => `${id}|${change.field}`)),
  );
  const groups = new Map<string, Correction>();
  for (const item of order.items) {
    for (const field of [
      "product",
      "brand",
      "style",
      "color",
      "size",
      "team",
      "group",
      "department",
      "pickup",
      "household",
    ] as const) {
      const from = item.raw[field];
      if (from === undefined || from === item[field] || touched.has(`${item.id}|${field}`))
        continue;
      const key = [field, from, item[field]].join("\u0001");
      const entry = groups.get(key) ?? {
        field: FIELD_LABEL(field),
        from,
        to: item[field] || "Blank",
        how: "Standardized on import",
        rows: [],
        count: 0,
      };
      if (item.sourceRow !== null && entry.rows.at(-1) !== item.sourceRow)
        entry.rows.push(item.sourceRow);
      entry.count += 1;
      groups.set(key, entry);
    }
  }
  return [...groups.values()];
}

export const userCorrections = (changes: ChangeEntry[]): Correction[] =>
  changes.map((change) => ({
    field: FIELD_LABEL(change.field),
    from: change.from || "Blank",
    to: change.to || "Blank",
    how: change.source === "bulk" ? "Changed by you, in bulk" : "Changed by you",
    rows: change.rows,
    count: change.itemIds.length,
  }));

const LEVEL_LABEL: Record<Issue["level"], string> = {
  error: "Error",
  warning: "Warning",
  info: "Note",
};

function discrepancyDoc(order: Order): Section[] {
  const review = reviewOrder(order);
  const accepted = review.warnings.filter((issue) => issue.id in order.acknowledged);
  const open = [...review.errors, ...review.openWarnings];
  const corrections = [...userCorrections(order.changes), ...importCorrections(order)];
  const excluded = order.items.filter((item) => item.excluded);
  const check = reconcile(order);
  const skipped = order.ledger.filter(
    (entry) => entry.status !== "imported" && entry.status !== "blank" && entry.status !== "header",
  );
  const issueTable = (issues: Issue[]): Block => ({
    type: "table",
    columns: [
      { label: "Type", weight: 0.8 },
      { label: "Problem", weight: 3 },
      { label: "Details", weight: 4 },
      { label: "Rows", weight: 1.2 },
    ],
    rows: issues.map((issue) => [
      LEVEL_LABEL[issue.level],
      issue.title,
      issue.detail,
      rowsText(issue.rows),
    ]),
  });
  const blocks: Block[] = [
    {
      type: "facts",
      items: [
        ["Open problems", number(open.length)],
        ["Accepted warnings", number(accepted.length)],
        ["Corrections", number(corrections.length)],
        ["Lines left out", number(excluded.length)],
        [
          "Quantity check",
          check.ok ? `All documents show ${number(check.expected)} garments` : "Counts don't match",
        ],
      ],
    },
    { type: "heading", text: "Open problems" },
    open.length > 0 ? issueTable(open) : { type: "text", text: "None." },
    { type: "heading", text: "Accepted warnings" },
    accepted.length > 0 ? issueTable(accepted) : { type: "text", text: "None." },
  ];
  if (review.infos.length > 0)
    blocks.push({ type: "heading", text: "Notes" }, issueTable(review.infos));
  blocks.push({ type: "heading", text: "Corrected data" });
  blocks.push(
    corrections.length > 0
      ? {
          type: "table",
          columns: [
            { label: "Field" },
            { label: "Was", weight: 2 },
            { label: "Now", weight: 2 },
            { label: "How", weight: 2 },
            { label: "Lines", align: "right", kind: "number", weight: 0.6 },
            { label: "Rows", weight: 1.4 },
          ],
          rows: corrections.map((entry) => [
            entry.field,
            entry.from,
            entry.to,
            entry.how,
            entry.count,
            rowsText(entry.rows),
          ]),
        }
      : { type: "text", text: "Nothing was changed." },
  );
  if (excluded.length > 0) {
    blocks.push(
      { type: "heading", text: "Lines left out" },
      {
        type: "table",
        columns: [
          { label: "Row", weight: 0.6 },
          { label: "Customer", weight: 2 },
          { label: "Garment", weight: 2.4 },
          { label: "Quantity", align: "right", weight: 0.8 },
          { label: "Reason", weight: 2.4 },
        ],
        rows: excluded.map((item) => [
          item.sourceRow ?? "Added",
          item.name,
          [item.color, item.product, item.size].filter(Boolean).join(" "),
          item.quantity ?? item.raw.quantity ?? "",
          item.excludedReason,
        ]),
      },
    );
  }
  if (skipped.length > 0) {
    const label = {
      "before-header": "Above the headers",
      "repeated-header": "Repeated headers",
      total: "Total row",
      "no-items": "No garments",
    } as Record<string, string>;
    blocks.push(
      { type: "heading", text: "Spreadsheet rows not counted as garments" },
      {
        type: "table",
        columns: [
          { label: "Row", weight: 0.5 },
          { label: "Why", weight: 1.4 },
          { label: "Contents", weight: 5 },
        ],
        rows: skipped.map((entry) => [entry.row, label[entry.status] ?? entry.status, entry.text]),
      },
    );
  }
  return [{ breakBefore: false, blocks }];
}

export const STATUS_LABELS: Record<Order["status"], string> = {
  draft: "Draft",
  "needs-review": "Needs review",
  ready: "Ready",
  "in-production": "In production",
  packing: "Packing",
  completed: "Completed",
  archived: "Archived",
};

/** Labels are drawn by geometry, so they have their own builder in labels.ts. */
export function buildDocument(
  order: Order,
  kind: Exclude<DocKind, "labels">,
  options: RenderOptions,
): DocumentModel {
  let sections: Section[];
  let truncated: string | undefined;
  switch (kind) {
    case "summary":
      sections = summaryDoc(order);
      break;
    case "purchasing":
      sections = purchasingDoc(order, options);
      break;
    case "production":
      sections = productionDoc(order);
      break;
    case "packing":
      ({ sections, truncated } = packingDoc(order, options));
      break;
    case "personalization":
      sections = personalizationDoc(order);
      break;
    case "discrepancy":
      sections = discrepancyDoc(order);
      break;
  }
  const widest = Math.max(
    0,
    ...sections.flatMap((section) =>
      section.blocks.map((block) => (block.type === "table" ? block.columns.length : 0)),
    ),
  );
  return {
    kind,
    title: DOC_INFO[kind].title,
    orderName: order.name,
    facts: baseFacts(order),
    orientation: widest > 11 ? "landscape" : "portrait",
    sections,
    truncated,
  };
}
