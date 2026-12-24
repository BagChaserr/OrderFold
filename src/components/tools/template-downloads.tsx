"use client";

import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { LAYOUT_INFO } from "@/core/build/fields";
import type { DataTable } from "@/core/documents/types";
import { MIME } from "@/core/export";
import { renderCsv, renderXlsx } from "@/core/export/sheets";
import { LAYOUT_TEMPLATES } from "@/core/samples/templates";
import type { LayoutKind } from "@/core/types";
import { downloadBytes } from "@/lib/utils";

function toTable(layout: LayoutKind): DataTable {
  const [header, ...rows] = LAYOUT_TEMPLATES[layout].rows;
  const numeric = (index: number) => layout === "matrix" && index > 4;
  return {
    name: "Order",
    columns: header!.map((label, index) => ({
      label,
      type: numeric(index) || label === "Quantity" || label === "Hat Qty" ? "number" : "text",
    })),
    rows: rows.map((row) =>
      row.map((value, index) =>
        (numeric(index) || header![index] === "Quantity" || header![index] === "Hat Qty") &&
        value !== ""
          ? Number(value)
          : value,
      ),
    ),
  };
}

export function TemplateDownloads() {
  const save = async (layout: LayoutKind, format: "xlsx" | "csv") => {
    try {
      const table = toTable(layout);
      const bytes =
        format === "csv"
          ? renderCsv(table)
          : await renderXlsx([table], LAYOUT_INFO[layout].label, { totals: false });
      downloadBytes(
        bytes as BlobPart,
        `${LAYOUT_TEMPLATES[layout].fileName}.${format}`,
        MIME[format],
      );
    } catch {
      toast.error("The template didn't download. Try again.");
    }
  };
  return (
    <ul className="divide-y rounded-lg border">
      {(Object.keys(LAYOUT_TEMPLATES) as LayoutKind[]).map((layout) => (
        <li key={layout} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <h3 className="text-sm font-medium">{LAYOUT_INFO[layout].label}</h3>
            <p className="text-muted-foreground text-[13px]">{LAYOUT_INFO[layout].description}</p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => void save(layout, "xlsx")}>
              <Download /> Excel
              <span className="sr-only"> template: {LAYOUT_INFO[layout].label}</span>
            </Button>
            <Button size="sm" variant="outline" onClick={() => void save(layout, "csv")}>
              <Download /> CSV
              <span className="sr-only"> template: {LAYOUT_INFO[layout].label}</span>
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}
