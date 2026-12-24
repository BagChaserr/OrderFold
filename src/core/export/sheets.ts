import type { DataTable } from "../documents/types";

/**
 * Excel and Google Sheets run any CSV cell that starts with one of these characters. A leading
 * apostrophe makes the program treat it as text.
 */
export function neutralizeFormula(value: string): string {
  return /^[\s]*[=+\-@＝＋－＠\t\r]/.test(value) ? `'${value}` : value;
}

const csvCell = (value: string | number): string => {
  if (typeof value === "number") return String(value);
  const safe = neutralizeFormula(value);
  return /[",\n\r]/.test(safe) || /^\s|\s$/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function renderCsv(table: DataTable): Uint8Array {
  const lines = [
    table.columns.map((column) => csvCell(column.label)),
    ...table.rows.map((row) => row.map(csvCell)),
  ];
  // The BOM makes Excel read accented names correctly.
  return new TextEncoder().encode(`\uFEFF${lines.map((line) => line.join(",")).join("\r\n")}\r\n`);
}

function sheetName(name: string, used: Set<string>): string {
  const base =
    name
      .replace(/[\\/?*[\]:]/g, " ")
      .slice(0, 28)
      .trim() || "Sheet";
  let candidate = base;
  for (let copy = 2; used.has(candidate.toLowerCase()); copy += 1) candidate = `${base} ${copy}`;
  used.add(candidate.toLowerCase());
  return candidate;
}

export async function renderXlsx(
  tables: DataTable[],
  title: string,
  options: { totals: boolean } = { totals: true },
): Promise<Uint8Array> {
  const mod = await import("exceljs");
  const ExcelJS = mod.default ?? mod;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "OrderFold";
  workbook.title = title;
  const used = new Set<string>();
  for (const table of tables) {
    const sheet = workbook.addWorksheet(sheetName(table.name, used), {
      views: [{ state: "frozen", ySplit: 1 }],
      pageSetup: {
        orientation: table.columns.length > 7 ? "landscape" : "portrait",
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
        printTitlesRow: "1:1",
      },
    });
    sheet.addRow(table.columns.map((column) => column.label));
    const header = sheet.getRow(1);
    header.font = { bold: true };
    header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFECECEC" } };
    // Strings are written as text cells, so Excel shows "=1+1" or "07" as typed and runs nothing.
    for (const row of table.rows) sheet.addRow(row);
    table.columns.forEach((column, index) => {
      const target = sheet.getColumn(index + 1);
      let widest = column.label.length;
      for (const row of table.rows.slice(0, 1000))
        widest = Math.max(widest, String(row[index] ?? "").length);
      target.width = Math.min(48, Math.max(8, widest + 2));
      target.alignment = {
        vertical: "top",
        wrapText: widest > 46,
        horizontal: column.type === "number" ? "right" : "left",
      };
      if (column.type === "text") target.numFmt = "@";
    });
    const totals = table.columns.map((column, index) =>
      options.totals && column.type === "number" && ["Quantity", "Pieces"].includes(column.label)
        ? table.rows.reduce((sum, row) => sum + Number(row[index] ?? 0), 0)
        : null,
    );
    if (table.rows.length > 0) {
      sheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: table.rows.length + 1, column: table.columns.length },
      };
      if (totals.some((value) => value !== null)) {
        const row = sheet.addRow(
          totals.map((value, index) => value ?? (index === 0 ? "Total" : "")),
        );
        row.font = { bold: true };
        row.border = { top: { style: "thin" } };
      }
    }
  }
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}
