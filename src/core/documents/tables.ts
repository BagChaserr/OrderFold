import {
  acceptedItems,
  buildPacking,
  buildPersonalization,
  buildProduction,
  buildPurchasing,
} from "../aggregate";
import type { Order } from "../types";
import { reviewOrder } from "../validate/validate";
import { importCorrections, userCorrections } from "./build";
import type { CellValue, DataTable, DocKind } from "./types";

const text = (label: string) => ({ label, type: "text" as const });
const num = (label: string) => ({ label, type: "number" as const });

/** The same numbers as the printed documents, one record per row. */
export function buildDataTables(order: Order, kind: DocKind): DataTable[] {
  switch (kind) {
    case "summary": {
      const custom = [...new Set(order.items.flatMap((item) => Object.keys(item.custom)))];
      return [
        {
          name: "Order lines",
          columns: [
            text("Customer"), text("Order ID"), text("Email"), text("Phone"), text("Team"), text("Group"), text("Department"), text("Household"),
            text("Product"), text("Brand"), text("Style"), text("SKU"), text("Color"), text("Size"), num("Quantity"),
            text("Design"), text("Method"), text("Print location"), text("Printed name"), text("Number"), text("Notes"),
            text("Paid"), text("Pickup"), text("Shipping"), ...custom.map(text), text("Spreadsheet row"),
          ], // prettier-ignore
          rows: acceptedItems(order).map((item) => {
            const join = (key: "design" | "method" | "location") =>
              item.decorations
                .map((part) => part[key])
                .join("; ")
                .replace(/^(; )+$/, "");
            return [
              item.name, item.orderRef, item.email, item.phone, item.team, item.group, item.department, item.household,
              item.product, item.brand, item.style, item.sku, item.color, item.size, item.quantity ?? 0,
              join("design"), join("method"), join("location"), item.printedName, item.number, item.notes,
              item.paid, item.pickup, item.shipping, ...custom.map((label) => item.custom[label] ?? ""), item.sourceRow ?? "Added",
            ]; // prettier-ignore
          }),
        },
      ];
    }
    case "purchasing":
      return [
        {
          name: "Purchasing list",
          columns: [
            text("Brand"),
            text("Style"),
            text("Product"),
            text("Color"),
            text("Size"),
            num("Quantity"),
          ],
          rows: buildPurchasing(order).lines.map((line) => [
            line.brand,
            line.style,
            line.product,
            line.color,
            line.size,
            line.quantity,
          ]),
        },
      ];
    case "production":
      return [
        {
          name: "Production",
          columns: [
            num("Job"),
            text("Design"),
            text("Method"),
            text("Print location"),
            text("Product"),
            text("Brand"),
            text("Style"),
            text("Color"),
            text("Size"),
            num("Pieces"),
          ],
          rows: buildProduction(order).jobs.flatMap((job) =>
            job.rows.flatMap((row) =>
              job.sizes.flatMap((size): CellValue[][] =>
                row.bySize[size]
                  ? [
                      [
                        job.jobNumber,
                        job.design || (job.method || job.location ? "" : "No decoration"),
                        job.method,
                        job.location,
                        row.product,
                        row.brand,
                        row.style,
                        row.color,
                        size,
                        row.bySize[size],
                      ],
                    ]
                  : [],
              ),
            ),
          ),
        },
      ];
    case "packing":
    case "labels":
      return kind === "labels"
        ? [
            {
              name: "Bag labels",
              columns: [
                num("Slip"),
                text("Recipient"),
                text("Group"),
                text("Order ID"),
                num("Pieces"),
                text("Pickup"),
                text("Code"),
              ],
              rows: buildPacking(order).map((slip) => [
                slip.sequence,
                slip.recipient || "No name given",
                slip.groupLabel,
                slip.orderRefs.join(", "),
                slip.pieces,
                slip.pickup.join(", "),
                slip.code,
              ]),
            },
          ]
        : [
            {
              name: "Packing list",
              columns: [
                num("Slip"),
                text("Recipient"),
                text("Customer"),
                text("Order ID"),
                text("Product"),
                text("Color"),
                text("Size"),
                text("Design"),
                text("Printed name"),
                text("Number"),
                num("Quantity"),
                text("Pickup"),
                text("Code"),
              ],
              rows: buildPacking(order).flatMap(
                (slip) =>
                slip.items.map((item): CellValue[] => [
                  slip.sequence, slip.recipient || "No name given", item.name, item.orderRef, item.product, item.color, item.size,
                  [...new Set(item.decorations.map((part) => part.design).filter(Boolean))].join(" + "),
                  item.printedName, item.number, item.quantity ?? 0, item.pickup, slip.code,
                ]), // prettier-ignore
              ),
            },
          ];
    case "personalization":
      return [
        {
          name: "Personalization",
          columns: [
            text("Product"),
            text("Color"),
            text("Design"),
            text("Size"),
            text("Number"),
            text("Printed name"),
            text("Customer"),
            text("Team"),
            num("Quantity"),
            text("Notes"),
          ],
          rows: buildPersonalization(order).flatMap((group) =>
            group.items.map((item): CellValue[] => [
              group.product,
              group.color,
              group.design,
              item.size,
              item.number,
              item.printedName,
              item.name,
              item.team,
              item.quantity ?? 0,
              item.notes,
            ]),
          ),
        },
      ];
    case "discrepancy": {
      const { issues } = reviewOrder(order);
      return [
        {
          name: "Problems",
          columns: [text("Level"), text("Status"), text("Problem"), text("Details"), text("Rows")],
          rows: issues.map((issue) => [
            issue.level === "info" ? "note" : issue.level,
            issue.level === "info" ? "" : issue.id in order.acknowledged ? "Accepted" : "Open",
            issue.title,
            issue.detail,
            issue.rows.join(", "),
          ]),
        },
        {
          name: "Corrections",
          columns: [
            text("Field"),
            text("Was"),
            text("Now"),
            text("How"),
            num("Lines"),
            text("Rows"),
          ],
          rows: [...userCorrections(order.changes), ...importCorrections(order)].map((entry) => [
            entry.field,
            entry.from,
            entry.to,
            entry.how,
            entry.count,
            entry.rows.join(", "),
          ]),
        },
        {
          name: "Left out",
          columns: [
            text("Row"),
            text("Customer"),
            text("Product"),
            text("Color"),
            text("Size"),
            text("Quantity"),
            text("Reason"),
          ],
          rows: order.items
            .filter((item) => item.excluded)
            .map((item) => [
              String(item.sourceRow ?? "Added"),
              item.name,
              item.product,
              item.color,
              item.size,
              String(item.quantity ?? item.raw.quantity ?? ""),
              item.excludedReason,
            ]),
        },
      ];
    }
  }
}
