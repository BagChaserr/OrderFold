import Papa from "papaparse";
import { ImportError, IMPORT_LIMITS } from "./limits";
import type { RawCell, RawSheet } from "../types";

const DELIMITERS = [",", "\t", ";", "|"];

/** Decodes UTF-8 (with or without BOM), UTF-16 with BOM, and falls back to Windows-1252. */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    // Excel on Windows still saves "CSV" in the local code page.
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

export function cleanCellText(value: string): string {
  // Non-breaking spaces and zero-width characters come from web forms and break matching.
  return (
    value
      .replace(/[\u200B-\u200D\u2060\uFEFF]/g, "")
      .replace(/\u00A0/g, " ")
      .replace(/\r\n?/g, "\n")
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
      .trim()
      // Safe exports, OrderFold's included, put an apostrophe before text that looks like a formula.
      .replace(/^'(?=[=+\-@])/, "")
  );
}

export function assertCellLength(text: string, row: number): void {
  if (text.length <= IMPORT_LIMITS.maxCellLength) return;
  throw new ImportError(
    "cell-too-long",
    `Row ${row} has a cell with more than ${IMPORT_LIMITS.maxCellLength.toLocaleString("en-US")} characters. Shorten it and try again.`,
  );
}

/**
 * Picks the delimiter that splits the first lines into the most consistent number of columns.
 * Quoted text is handled by the real parser, so "Smith, John" does not mislead it.
 */
export function detectDelimiter(text: string): string {
  const sample = text.split(/\r\n|\n|\r/, 40).join("\n");
  let best = { delimiter: ",", score: 0 };
  for (const delimiter of DELIMITERS) {
    const { data } = Papa.parse<string[]>(sample, { delimiter, skipEmptyLines: "greedy" });
    if (data.length === 0) continue;
    const counts = new Map<number, number>();
    for (const row of data) counts.set(row.length, (counts.get(row.length) ?? 0) + 1);
    const [width, rows] = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]!;
    if (width < 2) continue;
    const score = (rows / data.length) * 10 + Math.min(width, 30) / 10;
    if (score > best.score) best = { delimiter, score };
  }
  return best.delimiter;
}

export function assertSheetLimits(rows: number, columns: number, cells: number): void {
  if (rows > IMPORT_LIMITS.maxRows) {
    throw new ImportError(
      "too-many-rows",
      `This sheet has more than ${IMPORT_LIMITS.maxRows.toLocaleString("en-US")} rows. Split it into smaller orders and import each one.`,
    );
  }
  if (columns > IMPORT_LIMITS.maxColumns) {
    throw new ImportError(
      "too-many-columns",
      `This sheet has more than ${IMPORT_LIMITS.maxColumns} columns. Delete the columns you don't need and try again.`,
    );
  }
  if (cells > IMPORT_LIMITS.maxCells) {
    throw new ImportError(
      "too-many-cells",
      "This sheet has too much data to process at once. Split it into smaller orders and import each one.",
    );
  }
}

/** The parser's own complaints about quotes, which otherwise swallow the rows that follow. */
const QUOTE_ERRORS = new Set(["InvalidQuotes", "MissingQuotes"]);
/** No spreadsheet writes this character, so using it as the quote turns quoting off. */
const NO_QUOTES = "\u0001";

export function parseDelimitedText(text: string, name: string, delimiter?: string): RawSheet {
  if (text.trim() === "") {
    throw new ImportError(
      "empty",
      "This file is empty. Check that you saved your data before exporting it.",
    );
  }
  const chosen = delimiter ?? detectDelimiter(text);
  const first = readRows(text, chosen, '"');
  let rows = first.rows;
  if (first.badQuoteRow !== null) {
    // A stray quote mark, as in 5" print. Reading quotes as plain text is safe only when no
    // cell relies on them, which shows as every line having the same number of cells.
    const plain = readRows(text, chosen, NO_QUOTES);
    const widths = new Set(
      plain.rows.filter((row) => row.some((cell) => cell.text !== "")).map((row) => row.length),
    );
    if (plain.badQuoteRow !== null || (chosen !== "\t" && widths.size > 1)) {
      throw new ImportError(
        "corrupt",
        `Row ${first.badQuoteRow} has a quotation mark (") that is opened but not closed properly, so the rows after it can't be read safely. Remove the mark or save the file as .xlsx, then try again.`,
      );
    }
    rows = plain.rows;
  }
  while (rows.length > 0 && rows.at(-1)!.every((cell) => cell.text === "")) rows.pop();
  if (rows.length === 0) throw new ImportError("empty", "This file has no data in it.");
  return { name, rows };
}

function readRows(
  text: string,
  delimiter: string,
  quoteChar: string,
): { rows: RawCell[][]; badQuoteRow: number | null } {
  const rows: RawCell[][] = [];
  let cells = 0;
  let columns = 0;
  let badQuoteRow: number | null = null;
  let failure: unknown = null;
  Papa.parse<string[]>(text, {
    delimiter,
    quoteChar,
    skipEmptyLines: false,
    step: (result, parser) => {
      const row = result.data.map((value) => ({ text: cleanCellText(value) }));
      rows.push(row);
      if (badQuoteRow === null && result.errors.some((error) => QUOTE_ERRORS.has(error.code))) {
        badQuoteRow = rows.length;
      }
      cells += row.length;
      columns = Math.max(columns, row.length);
      try {
        for (const cell of row) assertCellLength(cell.text, rows.length);
        assertSheetLimits(rows.length, columns, cells);
      } catch (error) {
        failure = error;
        parser.abort();
      }
    },
  });
  if (failure) throw failure;
  return { rows, badQuoteRow };
}
