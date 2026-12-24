import { zipSync } from "fflate";
import { buildDocument } from "../documents/build";
import { buildLabels } from "../documents/labels";
import { buildDataTables } from "../documents/tables";
import { DOC_INFO, DOC_KINDS, type DocKind, type RenderOptions } from "../documents/types";
import { buildPersonalization } from "../aggregate";
import type { Order } from "../types";
import { missingCharacters, type LoadedFonts } from "./font";
import { renderHtml, renderLabelsHtml } from "./html";
import { renderLabelsPdf, renderPdf } from "./pdf";
import { renderCsv, renderXlsx } from "./sheets";

export const EXPORT_FORMATS = ["pdf", "xlsx", "csv", "html", "zip"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export interface ExportFile {
  name: string;
  mime: string;
  bytes: Uint8Array;
}

export const MIME: Record<ExportFormat, string> = {
  pdf: "application/pdf",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv;charset=utf-8",
  html: "text/html;charset=utf-8",
  zip: "application/zip",
};

/** Safe on Windows, macOS and Linux, and still readable. */
export function fileSlug(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 60)
    .replace(/-+$/, "");
  return /^(con|prn|aux|nul|com\d|lpt\d)?$/.test(slug) ? `order-${slug || "documents"}` : slug;
}

export const exportName = (order: Order, kind: DocKind | "all", format: ExportFormat): string =>
  `${fileSlug(order.name)}-${kind === "all" ? "documents" : DOC_INFO[kind].file}.${format}`;

export async function exportDocument(
  order: Order,
  kind: DocKind,
  format: Exclude<ExportFormat, "zip">,
  options: RenderOptions,
  fonts: LoadedFonts,
): Promise<ExportFile> {
  const full = { ...options, limit: undefined };
  let bytes: Uint8Array;
  if (format === "csv") bytes = renderCsv(buildDataTables(order, kind)[0]!);
  else if (format === "xlsx")
    bytes = await renderXlsx(
      buildDataTables(order, kind),
      `${DOC_INFO[kind].title}: ${order.name}`,
    );
  else if (kind === "labels") {
    const sheet = buildLabels(order, full.labels, fonts);
    bytes =
      format === "pdf"
        ? await renderLabelsPdf(sheet, order.name, fonts)
        : new TextEncoder().encode(renderLabelsHtml(sheet, order.name));
  } else {
    const model = buildDocument(order, kind, full);
    bytes =
      format === "pdf"
        ? await renderPdf(model, full, fonts)
        : new TextEncoder().encode(renderHtml(model, full));
  }
  return { name: exportName(order, kind, format), mime: MIME[format], bytes };
}

/** Everything in one download: a PDF of each document and one workbook with all the data. */
export async function exportZip(
  order: Order,
  options: RenderOptions,
  fonts: LoadedFonts,
  onProgress?: (done: number, total: number) => void,
): Promise<ExportFile> {
  const kinds = DOC_KINDS.filter(
    (kind) => kind !== "personalization" || buildPersonalization(order).length > 0,
  );
  const files: Record<string, Uint8Array> = {};
  let done = 0;
  for (const kind of kinds) {
    const file = await exportDocument(order, kind, "pdf", options, fonts);
    files[file.name] = file.bytes;
    done += 1;
    onProgress?.(done, kinds.length + 1);
  }
  const tables = kinds
    .filter((kind) => kind !== "labels")
    .flatMap((kind) => buildDataTables(order, kind));
  files[`${fileSlug(order.name)}-data.xlsx`] = await renderXlsx(tables, order.name);
  onProgress?.(kinds.length + 1, kinds.length + 1);
  // PDFs and workbooks are compressed already, so level 1 saves time.
  return {
    name: exportName(order, "all", "zip"),
    mime: MIME.zip,
    bytes: zipSync(files, { level: 1 }),
  };
}

/** Names the PDF font can't print, so the user can choose printable HTML instead. */
export function unprintable(order: Order, fonts: LoadedFonts): string[] {
  const values = order.items.flatMap((item) => [
    item.name,
    item.product,
    item.color,
    item.size,
    item.printedName,
    item.number,
    item.notes,
    item.team,
    ...item.decorations.map((part) => part.design),
  ]);
  return missingCharacters([order.name, order.customer, ...values], fonts.regular);
}
