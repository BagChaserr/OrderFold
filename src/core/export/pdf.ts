import type { jsPDF } from "jspdf";
import type {
  Block,
  CellValue,
  Column,
  DocumentModel,
  RenderOptions,
  Section,
  TableBlock,
} from "../documents/types";
import type { LabelSheet } from "../documents/labels";
import { printable, wrapText, type FontMetrics, type LoadedFonts } from "./font";

const MARGIN = 40;
const FOOTER = 26;
const FONT = "NotoSans";

function toBase64(bytes: Uint8Array): string {
  let text = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(text);
}

async function newDocument(
  options: { format: [number, number]; unit: "pt" | "in"; landscape?: boolean },
  fonts: LoadedFonts,
  title: string,
) {
  const { jsPDF: JsPdf } = await import("jspdf");
  const doc = new JsPdf({
    unit: options.unit,
    format: options.format,
    orientation:
      options.landscape || options.format[0] > options.format[1] ? "landscape" : "portrait",
    compress: true,
    putOnlyUsedFonts: true,
  });
  doc.addFileToVFS("NotoSans-Regular.ttf", toBase64(fonts.files.regular));
  doc.addFont("NotoSans-Regular.ttf", FONT, "normal");
  doc.addFileToVFS("NotoSans-Bold.ttf", toBase64(fonts.files.bold));
  doc.addFont("NotoSans-Bold.ttf", FONT, "bold");
  doc.setFont(FONT, "normal");
  doc.setProperties({ title, creator: "OrderFold" });
  return doc;
}

const cellText = (value: CellValue, column: Column): string =>
  typeof value === "number" && column.kind === "number"
    ? value.toLocaleString("en-US")
    : String(value);

class Writer {
  y = MARGIN;
  readonly width: number;
  readonly height: number;

  constructor(
    readonly doc: jsPDF,
    readonly fonts: LoadedFonts,
    readonly model: DocumentModel,
    readonly options: RenderOptions,
  ) {
    this.width = doc.internal.pageSize.getWidth();
    this.height = doc.internal.pageSize.getHeight();
  }

  get inner() {
    return this.width - MARGIN * 2;
  }
  get bottom() {
    return this.height - MARGIN - FOOTER;
  }

  metrics = (bold: boolean): FontMetrics => (bold ? this.fonts.bold : this.fonts.regular);

  text(
    value: string,
    x: number,
    y: number,
    style: {
      size?: number;
      bold?: boolean;
      gray?: number;
      align?: "left" | "right" | "center";
    } = {},
  ) {
    if (value === "") return;
    const { size = 9, bold = false, gray = 20, align = "left" } = style;
    const font = this.metrics(bold);
    const clean = printable(value, font);
    // Alignment is worked out here because jsPDF measures embedded fonts slowly.
    const width = align === "left" ? 0 : font.width(clean, size);
    this.doc.setFont(FONT, bold ? "bold" : "normal");
    this.doc.setFontSize(size);
    this.doc.setTextColor(gray);
    this.doc.text(clean, align === "right" ? x - width : align === "center" ? x - width / 2 : x, y);
  }

  newPage() {
    this.doc.addPage();
    this.y = MARGIN;
    if (this.model.kind !== "packing") {
      this.text(`${this.model.title}: ${this.model.orderName}`.slice(0, 110), MARGIN, this.y + 6, {
        size: 8,
        gray: 90,
      });
      this.y += 18;
    }
  }

  ensure(height: number) {
    if (this.y + height > this.bottom) this.newPage();
  }

  /** Business name and logo on the left, returns the height used. */
  branding(x: number, y: number): number {
    const { branding } = this.options;
    if (!branding) return 0;
    let left = x;
    let height = 0;
    if (branding.logo) {
      try {
        const image = this.doc.getImageProperties(branding.logo);
        const scale = Math.min(110 / image.width, 34 / image.height);
        const size = { width: image.width * scale, height: image.height * scale };
        this.doc.addImage(branding.logo, image.fileType, left, y, size.width, size.height);
        left += size.width + 10;
        height = size.height;
      } catch {
        // A damaged logo must not stop an order from printing.
      }
    }
    if (branding.name) {
      this.text(branding.name, left, y + 10, { size: 10.5, bold: true });
      const contact = [
        branding.address.replace(/\n+/g, ", "),
        branding.phone,
        branding.email,
        branding.website,
      ]
        .filter(Boolean)
        .join("  ·  ");
      const lines = contact
        ? wrapText(
            printable(contact, this.fonts.regular),
            this.inner * 0.6,
            7.5,
            this.fonts.regular,
          ).slice(0, 3)
        : [];
      lines.forEach((line, index) =>
        this.text(line, left, y + 20 + index * 9.5, { size: 7.5, gray: 80 }),
      );
      height = Math.max(height, 14 + lines.length * 9.5);
    }
    return height === 0 ? 0 : height + 10;
  }

  title() {
    this.y += this.branding(MARGIN, this.y);
    this.text(this.model.title, MARGIN, this.y + 16, { size: 18, bold: true });
    this.y += 26;
    this.facts(this.model.facts);
    this.rule();
  }

  rule(gray = 190) {
    this.doc.setDrawColor(gray);
    this.doc.setLineWidth(0.6);
    this.doc.line(MARGIN, this.y, this.width - MARGIN, this.y);
    this.y += 10;
  }

  facts(items: [string, string][], draw = true): number {
    const columns = this.inner > 600 ? 4 : 3;
    const gap = 12;
    const width = (this.inner - gap * (columns - 1)) / columns;
    const start = this.y;
    for (let index = 0; index < items.length; index += columns) {
      const row = items.slice(index, index + columns).map(([label, value]) => ({
        label,
        lines: wrapText(printable(value, this.fonts.regular), width, 9.5, this.fonts.regular),
      }));
      const height = 11 + Math.max(...row.map((entry) => entry.lines.length)) * 12 + 5;
      if (draw) {
        this.ensure(height);
        row.forEach((entry, column) => {
          const x = MARGIN + column * (width + gap);
          this.text(entry.label, x, this.y + 7, { size: 7.5, gray: 95 });
          entry.lines.forEach((line, at) =>
            this.text(line, x, this.y + 18 + at * 12, { size: 9.5 }),
          );
        });
      }
      this.y += height;
    }
    const used = this.y - start;
    if (!draw) this.y = start;
    return used;
  }

  // -------------------------------------------------------------- Tables

  private columnWidths(block: TableBlock, size: number, pad: number): number[] {
    const bold = this.fonts.bold;
    const sampleRows =
      block.rows.length > 400
        ? block.rows.filter((_, index) => index % Math.ceil(block.rows.length / 400) === 0)
        : block.rows;
    const minimum = block.columns.map((column, index) => {
      const words = (text: string) =>
        Math.max(
          0,
          ...text.split(/[\s\n]+/).map((word) => bold.width(printable(word, bold), size)),
        );
      let widest = words(column.label);
      if (column.kind === "check") return Math.max(widest, 12) + pad * 2 + 0.5;
      if (column.kind === "number") {
        // Every number is measured, because a wrapped total could be misread.
        for (const row of block.rows)
          widest = Math.max(widest, bold.width(cellText(row[index] ?? "", column), size));
        if (block.foot)
          widest = Math.max(widest, bold.width(cellText(block.foot[index] ?? "", column), size));
      } else {
        for (const row of sampleRows)
          widest = Math.max(widest, words(cellText(row[index] ?? "", column)));
      }
      return Math.min(widest, column.kind === "number" ? 90 : 130) + pad * 2 + 0.5;
    });
    const needed = minimum.reduce((sum, value) => sum + value, 0);
    if (needed >= this.inner) return minimum.map((value) => (value / needed) * this.inner);
    const weights = block.columns.map((column) =>
      column.kind === "check" ? 0 : (column.weight ?? 1),
    );
    const totalWeight = weights.reduce((sum, value) => sum + value, 0) || 1;
    const spare = this.inner - needed;
    return minimum.map((value, index) => value + (spare * weights[index]!) / totalWeight);
  }

  table(block: TableBlock, draw = true): number {
    const pad = 4;
    const size = block.columns.length > 15 ? 7.5 : 8.5;
    const lineHeight = size * 1.3;
    const widths = this.columnWidths(block, size, pad);
    const { blackAndWhite } = this.options;
    const start = this.y;
    let measured = 0;

    const layout = (values: CellValue[], bold: boolean) =>
      block.columns.map((column, index) => {
        const strong = bold || Boolean(column.strong);
        const font = this.metrics(strong);
        return {
          strong,
          lines: wrapText(
            printable(cellText(values[index] ?? "", column), font),
            widths[index]! - pad * 2,
            size,
            font,
          ),
        };
      });
    const heightOf = (cells: { lines: string[] }[]) =>
      Math.max(1, ...cells.map((cell) => cell.lines.length)) * lineHeight + pad * 1.6;

    const paint = (
      cells: ReturnType<typeof layout>,
      height: number,
      kind: "head" | "body" | "foot",
    ) => {
      if (kind !== "body" && !blackAndWhite) {
        this.doc.setFillColor(kind === "head" ? "#ececec" : "#f6f6f6");
        this.doc.rect(MARGIN, this.y, this.inner, height, "F");
      }
      this.doc.setDrawColor(kind === "body" ? 210 : 120);
      this.doc.setLineWidth(kind === "body" ? 0.4 : 0.8);
      this.doc.line(MARGIN, this.y + height, MARGIN + this.inner, this.y + height);
      if (kind === "foot") this.doc.line(MARGIN, this.y, MARGIN + this.inner, this.y);
      let x = MARGIN;
      cells.forEach((cell, index) => {
        const column = block.columns[index]!;
        const width = widths[index]!;
        if (column.kind === "check" && kind === "body") {
          this.doc.setDrawColor(60);
          this.doc.setLineWidth(0.8);
          this.doc.rect(x + pad, this.y + pad * 0.9, 9, 9, "S");
        }
        const align = column.align ?? "left";
        const at =
          align === "right" ? x + width - pad : align === "center" ? x + width / 2 : x + pad;
        cell.lines.forEach((line, row) =>
          this.text(line, at, this.y + pad * 0.8 + size + row * lineHeight, {
            size,
            bold: cell.strong,
            align,
          }),
        );
        x += width;
      });
      this.y += height;
    };

    const head = layout(
      block.columns.map((column) => column.label),
      true,
    );
    const headHeight = heightOf(head);
    if (block.caption) {
      if (draw) {
        this.ensure(headHeight * 2 + 12);
        this.text(block.caption, MARGIN, this.y + 8, { size: 8, gray: 90 });
        this.y += 12;
      }
      measured += 12;
    }
    const foot = block.foot ? layout(block.foot, true) : null;
    const footHeight = foot ? heightOf(foot) : 0;
    measured += headHeight + footHeight + 10;

    if (!draw) {
      for (const row of block.rows) measured += heightOf(layout(row, false));
      this.y = start;
      return measured;
    }

    const firstRow = block.rows[0] ? heightOf(layout(block.rows[0], false)) : 0;
    this.ensure(Math.min(headHeight + firstRow, 200));
    paint(head, headHeight, "head");
    block.rows.forEach((row, index) => {
      const cells = layout(row, false);
      const height = heightOf(cells);
      // The total stays with the last row, never alone at the top of a page.
      const reserve = index === block.rows.length - 1 ? footHeight : 0;
      if (
        this.y + height + reserve > this.bottom &&
        height + reserve + headHeight < this.bottom - MARGIN - 20
      ) {
        this.newPage();
        paint(head, headHeight, "head");
      }
      if (this.y + height <= this.bottom) {
        paint(cells, height, "body");
        return;
      }
      // A cell longer than a page is continued rather than cut off.
      const total = Math.max(...cells.map((cell) => cell.lines.length));
      for (let line = 0; line < total;) {
        let room = Math.floor((this.bottom - this.y - pad * 1.6) / lineHeight);
        if (room < 1) {
          this.newPage();
          paint(head, headHeight, "head");
          room = Math.floor((this.bottom - this.y - pad * 1.6) / lineHeight);
        }
        const part = cells.map((cell) => ({ ...cell, lines: cell.lines.slice(line, line + room) }));
        paint(part, heightOf(part), "body");
        line += room;
      }
    });
    if (foot) {
      if (this.y + footHeight > this.bottom) {
        this.newPage();
        paint(head, headHeight, "head");
      }
      paint(foot, footHeight, "foot");
    }
    this.y += 10;
    return this.y - start;
  }

  // -------------------------------------------------------------- Blocks

  private textLines(text: string, size: number, bold: boolean) {
    const font = this.metrics(bold);
    return wrapText(printable(text, font), this.inner, size, font);
  }

  block(block: Block, next?: Block) {
    switch (block.type) {
      case "heading": {
        const detailWidth = block.detail ? this.fonts.regular.width(block.detail, 9) + 12 : 0;
        const lines = wrapText(
          printable(block.text, this.fonts.bold),
          this.inner - detailWidth,
          11.5,
          this.fonts.bold,
        );
        // A heading never sits alone at the foot of a page.
        this.ensure(lines.length * 15 + (next?.type === "table" ? 60 : 30));
        this.y += 4;
        if (block.detail)
          this.text(block.detail, this.width - MARGIN, this.y + 10, {
            size: 9,
            gray: 70,
            align: "right",
          });
        for (const line of lines) {
          this.text(line, MARGIN, this.y + 10, { size: 11.5, bold: true });
          this.y += 15;
        }
        this.y += 3;
        break;
      }
      case "facts":
        this.facts(block.items);
        this.y += 4;
        break;
      case "table":
        this.table(block);
        break;
      case "text": {
        const bold = block.tone === "strong";
        for (const line of this.textLines(block.text, 9, bold)) {
          this.ensure(13);
          this.text(line, MARGIN, this.y + 9, {
            size: 9,
            bold,
            gray: block.tone === "muted" ? 85 : 20,
          });
          this.y += 13;
        }
        this.y += 5;
        break;
      }
      case "lines":
        this.ensure(20 + block.count * 22);
        this.text(block.label, MARGIN, this.y + 9, { size: 8, gray: 90 });
        this.y += 12;
        this.doc.setDrawColor(170);
        this.doc.setLineWidth(0.5);
        for (let index = 0; index < block.count; index += 1) {
          this.y += 20;
          this.doc.line(MARGIN, this.y, this.width - MARGIN, this.y);
        }
        this.y += 12;
        break;
    }
  }

  private letterheadHeight = 62;

  letterhead(section: Section) {
    const head = section.letterhead!;
    this.y += this.branding(MARGIN, this.y);
    head.right.forEach((line, index) =>
      this.text(line, this.width - MARGIN, this.y + 10 + index * 12, {
        size: 9,
        gray: 70,
        align: "right",
      }),
    );
    const lines = wrapText(
      printable(head.title, this.fonts.bold),
      this.inner - 130,
      17,
      this.fonts.bold,
    );
    for (const line of lines) {
      this.text(line, MARGIN, this.y + 15, { size: 17, bold: true });
      this.y += 21;
    }
    this.text(
      `${this.model.title.replace(/s$/, "")} for ${this.model.orderName}`.slice(0, 120),
      MARGIN,
      this.y + 8,
      { size: 8.5, gray: 80 },
    );
    this.y += 16;
    this.rule();
  }

  sectionHeight(section: Section): number {
    let height = this.letterheadHeight + (this.options.branding ? 48 : 0);
    for (const block of section.blocks) {
      if (block.type === "table") height += this.table(block, false);
      else if (block.type === "facts") height += this.facts(block.items, false) + 4;
      else if (block.type === "text")
        height += this.textLines(block.text, 9, false).length * 13 + 5;
      else height += 40;
    }
    return height;
  }

  section(section: Section, first: boolean) {
    if (!first) {
      if (section.breakBefore) this.newPage();
      else if (section.keepTogether) {
        const height = this.sectionHeight(section);
        if (this.y + 24 + height > this.bottom) this.newPage();
        else {
          this.y += 8;
          this.doc.setLineDashPattern([3, 3], 0);
          this.rule(150);
          this.doc.setLineDashPattern([], 0);
          this.y += 6;
        }
      }
    }
    if (section.letterhead) this.letterhead(section);
    section.blocks.forEach((block, index) => this.block(block, section.blocks[index + 1]));
  }

  footers() {
    const pages = this.doc.getNumberOfPages();
    for (let page = 1; page <= pages; page += 1) {
      this.doc.setPage(page);
      const y = this.height - MARGIN + 6;
      const label = `Page ${page} of ${pages}`;
      this.text(label, this.width - MARGIN, y, { size: 7.5, gray: 95, align: "right" });
      const left = printable(`${this.model.orderName}  ·  ${this.model.title}`, this.fonts.regular);
      const room = this.inner - 90;
      let shown = left;
      while (this.fonts.regular.width(shown, 7.5) > room) shown = `${shown.slice(0, -2)}…`;
      this.text(shown, MARGIN, y, { size: 7.5, gray: 95 });
    }
  }
}

const PAPER: Record<RenderOptions["paper"], [number, number]> = {
  letter: [612, 792],
  a4: [595.28, 841.89],
};

export async function renderPdf(
  model: DocumentModel,
  options: RenderOptions,
  fonts: LoadedFonts,
): Promise<Uint8Array> {
  const [width, height] = PAPER[options.paper];
  const landscape = model.orientation === "landscape";
  const doc = await newDocument(
    { unit: "pt", format: landscape ? [height, width] : [width, height], landscape },
    fonts,
    `${model.title}: ${model.orderName}`,
  );
  const writer = new Writer(doc, fonts, model, options);
  if (model.kind !== "packing") writer.title();
  model.sections.forEach((section, index) => writer.section(section, index === 0));
  if (model.sections.length === 0)
    writer.block({ type: "text", text: "There is nothing to print in this order." });
  writer.footers();
  return new Uint8Array(doc.output("arraybuffer"));
}

export async function renderLabelsPdf(
  sheet: LabelSheet,
  orderName: string,
  fonts: LoadedFonts,
): Promise<Uint8Array> {
  const { geometry } = sheet;
  const doc = await newDocument(
    { unit: "in", format: [geometry.pageWidth, geometry.pageHeight] },
    fonts,
    `Bag labels: ${orderName}`,
  );
  let page = 0;
  doc.setTextColor(0);
  doc.setFillColor("#000000");
  for (const label of sheet.labels) {
    while (page < label.page) {
      doc.addPage(
        [geometry.pageWidth, geometry.pageHeight],
        geometry.pageWidth > geometry.pageHeight ? "landscape" : "portrait",
      );
      page += 1;
    }
    for (const mark of label.marks) {
      if (mark.type === "text") {
        doc.setFont(FONT, mark.bold ? "bold" : "normal");
        doc.setFontSize(mark.size);
        doc.text(mark.text, label.x + mark.x, label.y + mark.y);
      } else {
        const cell = mark.size / mark.modules.length;
        mark.modules.forEach((row, y) => {
          // Runs are drawn as one bar, so printers show no hairlines between modules.
          for (let x = 0; x < row.length; x += 1) {
            if (!row[x]) continue;
            let end = x;
            while (row[end + 1]) end += 1;
            doc.rect(
              label.x + mark.x + x * cell,
              label.y + mark.y + y * cell,
              (end - x + 1) * cell,
              cell * 1.02,
              "F",
            );
            x = end;
          }
        });
      }
    }
  }
  return new Uint8Array(doc.output("arraybuffer"));
}
