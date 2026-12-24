import type { LabelSheet } from "../documents/labels";
import type {
  Block,
  CellValue,
  Column,
  DocumentModel,
  RenderOptions,
  TableBlock,
} from "../documents/types";

export const escapeHtml = (value: string): string =>
  value.replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!,
  );

const cell = (value: CellValue, column: Column): string =>
  escapeHtml(
    typeof value === "number" && column.kind === "number"
      ? value.toLocaleString("en-US")
      : String(value),
  ).replace(/\n/g, "<br>");

function table(block: TableBlock): string {
  const attr = (column: Column) => {
    const names = [
      column.align ?? "left",
      column.kind === "check" ? "check" : "",
      column.strong ? "strong" : "",
    ].filter(Boolean);
    return ` class="${names.join(" ")}"`;
  };
  const total = block.columns.reduce((sum, column) => sum + (column.weight ?? 1), 0);
  return [
    block.caption ? `<p class="muted">${escapeHtml(block.caption)}</p>` : "",
    `<table><colgroup>${block.columns.map((column) => `<col style="width:${(((column.weight ?? 1) / total) * 100).toFixed(2)}%">`).join("")}</colgroup>`,
    `<thead><tr>${block.columns.map((column) => `<th scope="col"${attr(column)}>${escapeHtml(column.label)}</th>`).join("")}</tr></thead>`,
    `<tbody>${block.rows
      .map(
        (row) =>
          `<tr>${block.columns.map((column, index) => `<td${attr(column)}>${column.kind === "check" ? '<span class="box"></span>' : cell(row[index] ?? "", column)}</td>`).join("")}</tr>`,
      )
      .join("")}`,
    block.foot
      ? `<tr class="foot">${block.columns.map((column, index) => `<td${attr(column)}>${cell(block.foot![index] ?? "", column)}</td>`).join("")}</tr>`
      : "",
    "</tbody></table>",
  ].join("");
}

const facts = (items: [string, string][]) =>
  `<dl>${items.map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join("")}</dl>`;

function block(item: Block): string {
  switch (item.type) {
    case "heading":
      return `<h2><span>${escapeHtml(item.text)}</span>${item.detail ? `<small>${escapeHtml(item.detail)}</small>` : ""}</h2>`;
    case "facts":
      return facts(item.items);
    case "table":
      return table(item);
    case "text":
      return `<p class="${item.tone ?? "normal"}">${escapeHtml(item.text).replace(/\n/g, "<br>")}</p>`;
    case "lines":
      return `<p class="muted">${escapeHtml(item.label)}</p>${'<div class="rule"></div>'.repeat(item.count)}`;
  }
}

function branding(options: RenderOptions): string {
  const brand = options.branding;
  if (!brand || (!brand.name && !brand.logo)) return "";
  // Only inline images are allowed, so a printed file never contacts another server.
  const logo =
    brand.logo && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(brand.logo)
      ? `<img src="${brand.logo}" alt="">`
      : "";
  const contact = [brand.address.replace(/\n+/g, ", "), brand.phone, brand.email, brand.website]
    .filter(Boolean)
    .join(" · ");
  return `<div class="brand">${logo}<div><strong>${escapeHtml(brand.name)}</strong>${contact ? `<br><span>${escapeHtml(contact)}</span>` : ""}</div></div>`;
}

const page = (title: string, css: string, body: string, watermark?: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title><style>${css}${
  watermark
    ? `body::before{content:"${watermark.replace(/[^\w ]/g, "")}";position:fixed;inset:0;display:grid;place-items:center;font:700 90px sans-serif;color:rgba(0,0,0,.09);transform:rotate(-28deg);pointer-events:none;z-index:9}`
    : ""
}</style></head><body>${body}</body></html>`;

/** A self-contained page: no scripts, no outside files. Also used for the on-screen preview. */
export function renderHtml(
  model: DocumentModel,
  options: RenderOptions,
  extra: { watermark?: string } = {},
): string {
  const paper = `${options.paper === "a4" ? "A4" : "letter"} ${model.orientation}`;
  const shade = options.blackAndWhite ? "transparent" : "#ececec";
  const css = `
@page{size:${paper};margin:.55in}
*{box-sizing:border-box}
body{font:12px/1.4 "Noto Sans",system-ui,-apple-system,"Segoe UI",sans-serif;color:#141414;background:#fff;margin:0;padding:.45in;max-width:${model.orientation === "landscape" ? "11in" : "8.5in"};margin-inline:auto}
h1{font-size:24px;margin:0 0 10px;line-height:1.2;overflow-wrap:anywhere}
h2{font-size:15px;margin:18px 0 6px;display:flex;justify-content:space-between;gap:16px;break-after:avoid;overflow-wrap:anywhere}
h2 small{font-weight:400;font-size:12px;color:#4a4a4a;white-space:nowrap}
dl{display:grid;grid-template-columns:repeat(3,1fr);gap:8px 16px;margin:0 0 12px}
dt{font-size:10px;color:#5c5c5c}dd{margin:0;overflow-wrap:anywhere}
table{width:100%;border-collapse:collapse;margin:0 0 14px;table-layout:auto}
thead{display:table-header-group}tr{break-inside:avoid}
th,td{padding:4px 6px;border-bottom:1px solid #d0d0d0;text-align:left;vertical-align:top;overflow-wrap:anywhere}
th{background:${shade};border-bottom:1px solid #777;font-size:11px}
.right{text-align:right;font-variant-numeric:tabular-nums;overflow-wrap:normal}.center{text-align:center}.strong{font-weight:700}
.foot td{font-weight:700;border-top:1px solid #777;border-bottom:1px solid #777}
.box{display:inline-block;width:12px;height:12px;border:1.2px solid #333}
.check{white-space:nowrap}.muted{color:#555}p{margin:0 0 8px;overflow-wrap:anywhere}p.strong{font-weight:700}
.rule{border-bottom:1px solid #aaa;height:26px}
.brand{display:flex;gap:12px;align-items:center;margin-bottom:14px;font-size:11px}.brand strong{font-size:14px}.brand img{max-width:150px;max-height:46px}
header{border-bottom:1px solid #bbb;margin-bottom:12px}
.letterhead{display:flex;justify-content:space-between;gap:20px}.letterhead div:last-child{text-align:right;color:#444;white-space:nowrap}
section.break{break-before:page}section.keep{break-inside:avoid;border-top:1px dashed #999;padding-top:14px;margin-top:14px}section.keep:first-of-type{border:0;margin:0;padding:0}
@media print{body{padding:0;max-width:none}}
@media screen{section.break{border-top:2px dashed #c4c4c4;margin-top:28px;padding-top:28px}}
@media screen and (max-width:640px){body{padding:16px}dl{grid-template-columns:repeat(2,1fr)}}`;
  const sections = model.sections.map((section) => {
    const name = section.breakBefore ? "break" : section.keepTogether ? "keep" : "";
    const head = section.letterhead
      ? `<header>${branding(options)}<div class="letterhead"><div><h1>${escapeHtml(section.letterhead.title)}</h1><p class="muted">${escapeHtml(`${model.title.replace(/s$/, "")} for ${model.orderName}`)}</p></div><div>${section.letterhead.right.map(escapeHtml).join("<br>")}</div></div></header>`
      : "";
    return `<section${name ? ` class="${name}"` : ""}>${head}${section.blocks.map(block).join("")}</section>`;
  });
  const top =
    model.kind === "packing"
      ? ""
      : `<header>${branding(options)}<h1>${escapeHtml(model.title)}</h1>${facts(model.facts)}</header>`;
  const note = model.truncated ? `<p class="strong">${escapeHtml(model.truncated)}</p>` : "";
  const empty =
    model.sections.length === 0 ? "<p>There is nothing to print in this order.</p>" : "";
  return page(
    `${model.title}: ${model.orderName}`,
    css,
    top + note + sections.join("") + empty,
    extra.watermark,
  );
}

export function renderLabelsHtml(
  sheet: LabelSheet,
  orderName: string,
  extra: {
    watermark?: string;
    outlines?: boolean;
    fontUrls?: { regular: string; bold: string };
  } = {},
): string {
  const { geometry } = sheet;
  const pages = Array.from({ length: sheet.pages }, (_, index) => {
    const labels = sheet.labels.filter((label) => label.page === index);
    const body = labels
      .map((label) => {
        const outline = extra.outlines
          ? `<rect class="outline" x="${label.x}" y="${label.y}" width="${geometry.width}" height="${geometry.height}" rx=".06"/>`
          : "";
        const marks = label.marks
          .map((mark) => {
            if (mark.type === "text") {
              return `<text x="${(label.x + mark.x).toFixed(4)}" y="${(label.y + mark.y).toFixed(4)}" font-size="${(mark.size / 72).toFixed(4)}"${mark.bold ? ' font-weight="700"' : ""}>${escapeHtml(mark.text)}</text>`;
            }
            const size = mark.size / mark.modules.length;
            const path = mark.modules
              .flatMap((row, y) =>
                row.map((on, x) =>
                  on
                    ? `M${(label.x + mark.x + x * size).toFixed(4)} ${(label.y + mark.y + y * size).toFixed(4)}h${size.toFixed(4)}v${size.toFixed(4)}h-${size.toFixed(4)}z`
                    : "",
                ),
              )
              .join("");
            return `<path d="${path}"/>`;
          })
          .join("");
        return `<g>${outline}${marks}</g>`;
      })
      .join("");
    return `<svg role="img" aria-label="Label sheet ${index + 1}" viewBox="0 0 ${geometry.pageWidth} ${geometry.pageHeight}" width="${geometry.pageWidth}in" height="${geometry.pageHeight}in">${body}</svg>`;
  });
  const faces = extra.fontUrls
    ? `@font-face{font-family:"Noto Sans";src:url("${extra.fontUrls.regular}");font-weight:400}@font-face{font-family:"Noto Sans";src:url("${extra.fontUrls.bold}");font-weight:700}`
    : "";
  const css = `${faces}@page{size:${geometry.pageWidth}in ${geometry.pageHeight}in;margin:0}*{margin:0;padding:0}
svg{display:block;font-family:"Noto Sans",Arial,sans-serif;break-after:page;white-space:pre}
.outline{fill:none;stroke:#b8b8b8;stroke-width:.008}
@media screen{body{background:#ececec;padding:16px}svg{background:#fff;margin:0 auto 16px;max-width:100%;height:auto;border:1px solid #ccc}}
@media print{.outline{display:none}}`;
  return page(
    `Bag labels: ${orderName}`,
    css,
    pages.join("") || "<p>There are no labels in this order.</p>",
    extra.watermark,
  );
}
