import QRCode from "qrcode";
import { buildPacking, type PackingSlip } from "../aggregate";
import { printable, wrapText, type LoadedFonts } from "../export/font";
import { groupItems, quantityOf } from "../aggregate";
import type { Order, OrderItem } from "../types";
import type { LabelFormatId, LabelSettings } from "./types";

/** All measurements in inches. */
export interface LabelGeometry {
  id: LabelFormatId;
  name: string;
  pageWidth: number;
  pageHeight: number;
  columns: number;
  rows: number;
  width: number;
  height: number;
  marginTop: number;
  marginLeft: number;
  pitchX: number;
  pitchY: number;
}

const mm = (value: number) => value / 25.4;

const FORMATS: Record<Exclude<LabelFormatId, "custom">, LabelGeometry> = {
  "avery-5160": { id: "avery-5160", name: "Letter, 30 per sheet, 1 × 2⅝ in (fits Avery 5160)", pageWidth: 8.5, pageHeight: 11, columns: 3, rows: 10, width: 2.625, height: 1, marginTop: 0.5, marginLeft: 0.1875, pitchX: 2.75, pitchY: 1 },
  "avery-5161": { id: "avery-5161", name: "Letter, 20 per sheet, 1 × 4 in (fits Avery 5161)", pageWidth: 8.5, pageHeight: 11, columns: 2, rows: 10, width: 4, height: 1, marginTop: 0.5, marginLeft: 0.15625, pitchX: 4.1875, pitchY: 1 },
  "avery-5163": { id: "avery-5163", name: "Letter, 10 per sheet, 2 × 4 in (fits Avery 5163)", pageWidth: 8.5, pageHeight: 11, columns: 2, rows: 5, width: 4, height: 2, marginTop: 0.5, marginLeft: 0.15625, pitchX: 4.1875, pitchY: 2 },
  "avery-5164": { id: "avery-5164", name: "Letter, 6 per sheet, 3⅓ × 4 in (fits Avery 5164)", pageWidth: 8.5, pageHeight: 11, columns: 2, rows: 3, width: 4, height: 10 / 3, marginTop: 0.5, marginLeft: 0.15625, pitchX: 4.1875, pitchY: 10 / 3 },
  "avery-l7160": { id: "avery-l7160", name: "A4, 21 per sheet, 63.5 × 38.1 mm (fits Avery L7160)", pageWidth: mm(210), pageHeight: mm(297), columns: 3, rows: 7, width: mm(63.5), height: mm(38.1), marginTop: mm(15.15), marginLeft: mm(7.25), pitchX: mm(66), pitchY: mm(38.1) },
  "avery-l7163": { id: "avery-l7163", name: "A4, 14 per sheet, 99.1 × 38.1 mm (fits Avery L7163)", pageWidth: mm(210), pageHeight: mm(297), columns: 2, rows: 7, width: mm(99.1), height: mm(38.1), marginTop: mm(15.15), marginLeft: mm(4.65), pitchX: mm(101.6), pitchY: mm(38.1) },
  "thermal-4x6": { id: "thermal-4x6", name: "Thermal roll, 4 × 6 in, one per label", pageWidth: 4, pageHeight: 6, columns: 1, rows: 1, width: 4, height: 6, marginTop: 0, marginLeft: 0, pitchX: 4, pitchY: 6 },
}; // prettier-ignore

export const LABEL_FORMATS = Object.values(FORMATS);

export function labelGeometry(settings: LabelSettings): LabelGeometry {
  if (settings.format !== "custom") return FORMATS[settings.format];
  const { width, height, columns, rows, marginTop, marginLeft, gapX, gapY } = settings.custom;
  const single = columns === 1 && rows === 1 && marginTop === 0 && marginLeft === 0;
  const usedWidth = marginLeft * 2 + columns * width + (columns - 1) * gapX;
  const usedHeight = marginTop * 2 + rows * height + (rows - 1) * gapY;
  return {
    id: "custom",
    name: "Custom",
    // One label per page is a roll, so the page is the label. Otherwise it is a sheet.
    pageWidth: single ? width : Math.max(8.5, usedWidth),
    pageHeight: single ? height : Math.max(11, usedHeight),
    columns,
    rows,
    width,
    height,
    marginTop,
    marginLeft,
    pitchX: width + gapX,
    pitchY: height + gapY,
  };
}

/** Explains why a custom size can't be printed, or returns null. */
export function checkLabelSettings(settings: LabelSettings): string | null {
  const geometry = labelGeometry(settings);
  if (settings.format === "custom") {
    const { width, height, columns, rows, gapX, gapY, marginLeft, marginTop } = settings.custom;
    const all = [width, height, columns, rows, gapX, gapY, marginLeft, marginTop];
    if (all.some((value) => !Number.isFinite(value) || value < 0))
      return "Every measurement needs a number, 0 or more.";
    if (width < 1 || height < 0.5) return "Labels must be at least 1 in wide and 0.5 in tall.";
    if (width > 12 || height > 18) return "Labels can be up to 12 × 18 in.";
    if (
      !Number.isInteger(columns) ||
      !Number.isInteger(rows) ||
      columns < 1 ||
      rows < 1 ||
      columns > 10 ||
      rows > 30
    )
      return "Use 1 to 10 columns and 1 to 30 rows.";
    if (
      marginLeft + columns * width + (columns - 1) * gapX > 13 ||
      marginTop + rows * height + (rows - 1) * gapY > 19
    )
      return "These labels don't fit on one sheet.";
  }
  const perPage = geometry.columns * geometry.rows;
  if (!Number.isInteger(settings.startAt) || settings.startAt < 1 || settings.startAt > perPage)
    return `Start position must be from 1 to ${perPage}.`;
  if (Math.abs(settings.offsetX) > 0.5 || Math.abs(settings.offsetY) > 0.5)
    return "Nudge labels by half an inch at most.";
  return null;
}

export type LabelMark =
  | { type: "text"; x: number; y: number; size: number; bold: boolean; text: string }
  | { type: "qr"; x: number; y: number; size: number; modules: boolean[][] };

export interface PlacedLabel {
  page: number;
  position: number;
  x: number;
  y: number;
  recipient: string;
  /** Positions in inches from the label's own corner. Text y is the baseline. */
  marks: LabelMark[];
}

export interface LabelSheet {
  geometry: LabelGeometry;
  pages: number;
  labels: PlacedLabel[];
  total: number;
}

function shortItems(items: OrderItem[]): string[] {
  const groups = groupItems(items, (item) =>
    [item.product, item.color, item.size, item.printedName, item.number].join("\u0001"),
  );
  return [...groups.values()].map((list) => {
    const item = list[0]!;
    const quantity = list.reduce((sum, entry) => sum + quantityOf(entry), 0);
    const personal = [item.printedName, item.number && `#${item.number}`].filter(Boolean).join(" ");
    return `${quantity} × ${[item.product || "Garment", item.color, item.size].filter(Boolean).join(", ")}${personal ? ` (${personal})` : ""}`;
  });
}

function qrModules(text: string): boolean[][] {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
  return Array.from({ length: modules.size }, (_, row) =>
    Array.from({ length: modules.size }, (_, column) => Boolean(modules.get(row, column))),
  );
}

const POINT = 1 / 72;

function drawLabel(
  slip: PackingSlip,
  total: number,
  geometry: LabelGeometry,
  settings: LabelSettings,
  fonts: LoadedFonts,
): LabelMark[] {
  const marks: LabelMark[] = [];
  const pad = Math.min(0.14, geometry.height * 0.09);
  const scale = Math.min(1.9, Math.max(0.75, Math.min(geometry.height / 2, geometry.width / 4)));
  const qrSize = settings.showQr
    ? Math.min(geometry.height - pad * 2, geometry.width * 0.24, 1.1)
    : 0;
  const textWidth = geometry.width - pad * 2 - (qrSize > 0 ? qrSize + 0.1 : 0);
  const bottom = geometry.height - pad;
  let y = pad;

  const write = (
    text: string,
    size: number,
    bold: boolean,
    width: number,
    maxLines = 1,
  ): boolean => {
    const font = bold ? fonts.bold : fonts.regular;
    const clean = printable(text, font);
    const lines = wrapText(clean, width, size * POINT, font);
    const lineHeight = size * POINT * 1.22;
    if (lines.length > maxLines || y + lines.length * lineHeight > bottom + 0.001) return false;
    for (const line of lines) {
      marks.push({ type: "text", x: pad, y: y + size * POINT * 0.95, size, bold, text: line });
      y += lineHeight;
    }
    return true;
  };
  /** Shrinks until the text fits, then cuts with an ellipsis so nothing runs off the label. */
  const fit = (text: string, sizes: number[], bold: boolean, width: number, maxLines: number) => {
    for (const size of sizes) if (write(text, size, bold, width, maxLines)) return;
    const size = sizes.at(-1)!;
    let cut = [...text];
    while (cut.length > 1) {
      cut = cut.slice(0, -1);
      if (write(`${cut.join("").trimEnd()}…`, size, bold, width, maxLines)) return;
    }
  };

  if (qrSize > 0) {
    marks.push({
      type: "qr",
      x: geometry.width - pad - qrSize,
      y: pad,
      size: qrSize,
      modules: qrModules(slip.code),
    });
  }
  const small = Math.max(6, 7.5 * Math.min(scale, 1.4));
  fit(
    slip.named ? slip.recipient : "No name given",
    [18, 15, 13, 11, 9].map((size) => size * scale).map((size) => Math.max(8, size)),
    true,
    textWidth,
    2,
  );
  const facts = [
    slip.orderRefs.length > 0
      ? `Order ${slip.orderRefs.slice(0, 3).join(", ")}${slip.orderRefs.length > 3 ? "…" : ""}`
      : "",
    slip.groupLabel,
    slip.pickup.length > 0 ? slip.pickup.join(", ") : "",
  ].filter(Boolean);
  const footer = `${slip.pieces} ${slip.pieces === 1 ? "piece" : "pieces"} · ${slip.sequence} of ${total}`;
  const footerHeight = small * POINT * 1.3;
  const hasRoom = () => y + small * POINT * 1.22 <= bottom - footerHeight;
  if (facts.length > 0 && hasRoom()) fit(facts.join("  ·  "), [small], false, textWidth, 1);

  if (settings.showItems) {
    const lines = shortItems(slip.items);
    y += 0.03;
    const room = bottom - footerHeight - y;
    // The largest size at which every item fits on a line of its own, down to the smallest.
    const size =
      [12, 10.5, 9, 8].find(
        (option) =>
          option > small &&
          lines.length * option * POINT * 1.22 <= room &&
          lines.every(
            (line) =>
              fonts.regular.width(printable(line, fonts.regular), option * POINT) <= textWidth,
          ),
      ) ?? small;
    for (let index = 0; index < lines.length; index += 1) {
      const linesLeft = Math.floor((bottom - footerHeight - y) / (size * POINT * 1.22) + 0.001);
      const itemsLeft = lines.length - index;
      if (linesLeft <= 0) break;
      if (linesLeft === 1 && itemsLeft > 1) {
        fit(`and ${itemsLeft} more, see packing slip`, [size], false, textWidth, 1);
        break;
      }
      // Below the QR code the text can use the full width.
      const width = y > pad + qrSize ? geometry.width - pad * 2 : textWidth;
      fit(lines[index]!, [size], false, width, 1);
    }
  }
  marks.push({ type: "text", x: pad, y: bottom, size: small, bold: true, text: footer });
  return marks;
}

export function buildLabels(
  order: Order,
  settings: LabelSettings,
  fonts: LoadedFonts,
  limit?: number,
): LabelSheet {
  const problem = checkLabelSettings(settings);
  if (problem) throw new Error(problem);
  const geometry = labelGeometry(settings);
  const slips = buildPacking(order);
  const perPage = geometry.columns * geometry.rows;
  const shown = limit ? slips.slice(0, limit) : slips;
  const labels = shown.map((slip, index): PlacedLabel => {
    const slot = index + settings.startAt - 1;
    const position = slot % perPage;
    return {
      page: Math.floor(slot / perPage),
      position: position + 1,
      x: geometry.marginLeft + (position % geometry.columns) * geometry.pitchX + settings.offsetX,
      y:
        geometry.marginTop +
        Math.floor(position / geometry.columns) * geometry.pitchY +
        settings.offsetY,
      recipient: slip.recipient,
      marks: drawLabel(slip, slips.length, geometry, settings, fonts),
    };
  });
  return {
    geometry,
    pages: labels.length === 0 ? 0 : labels.at(-1)!.page + 1,
    labels,
    total: slips.length,
  };
}
