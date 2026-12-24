import type { Cell, CellValue, Workbook } from "exceljs";
import { ImportError, IMPORT_LIMITS } from "./limits";
import { assertCellLength, assertSheetLimits, cleanCellText } from "./text-table";
import { assertSafeZip } from "./zip-guard";
import type { RawCell, RawSheet } from "../types";

/** "00" on the number 7 means the sheet shows 07. Jersey numbers depend on this. */
function applyZeroPadding(value: number, format: string | undefined): string | null {
  const mask = format?.split(";")[0]?.replace(/["\\]/g, "").trim() ?? "";
  if (!/^0{2,}$/.test(mask) || !Number.isInteger(value) || value < 0) return null;
  return String(value).padStart(mask.length, "0");
}

function formatNumber(value: number, format?: string): string {
  const padded = applyZeroPadding(value, format);
  if (padded !== null) return padded;
  if (Number.isInteger(value)) return value.toString();
  return String(Number(value.toPrecision(12)));
}

function formatDate(value: Date): string {
  return Number.isNaN(value.getTime()) ? "" : value.toISOString().slice(0, 10);
}

function valueToCell(value: CellValue | undefined, format?: string): RawCell {
  if (value === null || value === undefined) return { text: "" };
  if (typeof value === "string") return { text: cleanCellText(value) };
  if (typeof value === "number") return { text: formatNumber(value, format) };
  if (typeof value === "boolean") return { text: value ? "TRUE" : "FALSE" };
  if (value instanceof Date) return { text: formatDate(value) };
  if ("error" in value) return { text: String(value.error), problem: "error-value" };
  if ("richText" in value) {
    return { text: cleanCellText(value.richText.map((part) => part.text).join("")) };
  }
  if ("formula" in value || "sharedFormula" in value) {
    const result = (value as { result?: CellValue }).result;
    if (result === undefined || result === null) {
      return { text: "", formula: true, problem: "no-saved-value" };
    }
    return { ...valueToCell(result, format), formula: true };
  }
  if ("text" in value) {
    // Hyperlinks. The label can itself be rich text.
    const label = value.text as unknown;
    if (typeof label === "string") return { text: cleanCellText(label) };
    return valueToCell(label as CellValue, format);
  }
  return { text: "" };
}

function cellToRaw(cell: Cell): RawCell {
  const raw = valueToCell(cell.value, cell.numFmt);
  // ExcelJS repeats a merged cell's value in every cell it covers.
  if (cell.isMerged && cell.master.address !== cell.address && raw.text !== "") raw.merged = true;
  return raw;
}

async function newWorkbook(): Promise<Workbook> {
  const mod = await import("exceljs");
  const ExcelJS = mod.default ?? mod;
  return new ExcelJS.Workbook();
}

export async function parseXlsx(bytes: Uint8Array): Promise<RawSheet[]> {
  const names = assertSafeZip(bytes);
  if (!names.some((name) => name.replace(/^\//, "") === "xl/workbook.xml")) {
    throw new ImportError(
      "unsupported-type",
      "This isn't an Excel workbook OrderFold can read. Save it as .xlsx or .csv and try again.",
    );
  }

  const workbook = await newWorkbook();
  try {
    // ExcelJS types predate the split between Buffer and ArrayBuffer; it accepts both at runtime.
    const buffer = bytes.slice().buffer as unknown as Parameters<typeof workbook.xlsx.load>[0];
    await workbook.xlsx.load(buffer, {
      ignoreNodes: ["dataValidations", "conditionalFormatting", "drawing", "picture", "extLst"],
    });
  } catch {
    throw new ImportError(
      "corrupt",
      "This Excel file couldn't be read. Open it in Excel or Google Sheets, save a new copy and try again.",
    );
  }
  if (workbook.worksheets.length > IMPORT_LIMITS.maxSheets) {
    throw new ImportError(
      "too-many-cells",
      `This workbook has more than ${IMPORT_LIMITS.maxSheets} sheets. Save the order's sheet as its own file and try again.`,
    );
  }

  const sheets: RawSheet[] = [];
  let totalCells = 0;
  for (const worksheet of workbook.worksheets) {
    const rows: RawCell[][] = [];
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      const cells: RawCell[] = [];
      let filled = false;
      row.eachCell({ includeEmpty: false }, (cell, column) => {
        if (column > IMPORT_LIMITS.maxColumns) {
          if (cell.value !== null && cell.value !== "") assertSheetLimits(0, column, 0);
          return;
        }
        const raw = cellToRaw(cell);
        assertCellLength(raw.text, rowNumber);
        if (raw.text !== "" || raw.problem) filled = true;
        cells[column - 1] = raw;
      });
      if (!filled) return;
      // Formatting-only rows far below the data must not count, but real data there must.
      assertSheetLimits(rowNumber, cells.length, 0);
      while (rows.length < rowNumber - 1) rows.push([]);
      const dense = Array.from(cells, (cell) => cell ?? { text: "" });
      totalCells += dense.length;
      assertSheetLimits(0, 0, totalCells);
      rows.push(dense);
    });
    if (rows.length > 0) {
      sheets.push({ name: worksheet.name, rows, hidden: worksheet.state !== "visible" });
    }
  }
  if (sheets.length === 0) throw new ImportError("empty", "This workbook has no data in it.");
  // Visible sheets first, so a hidden lookup sheet is never the default choice.
  return sheets.sort((a, b) => Number(a.hidden ?? false) - Number(b.hidden ?? false));
}
