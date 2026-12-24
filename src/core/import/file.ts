import { ImportError, IMPORT_LIMITS } from "./limits";
import { decodeText, detectDelimiter, parseDelimitedText } from "./text-table";
import { parseXlsx } from "./xlsx";
import type { ParsedFile } from "../types";

const startsWith = (bytes: Uint8Array, signature: number[]) =>
  signature.every((byte, index) => bytes[index] === byte);

function looksBinary(bytes: Uint8Array): boolean {
  if (startsWith(bytes, [0xff, 0xfe]) || startsWith(bytes, [0xfe, 0xff])) return false;
  const end = Math.min(bytes.length, 4096);
  for (let index = 0; index < end; index += 1) if (bytes[index] === 0) return true;
  return false;
}

/** Reads a file by its content. The extension is only a hint, because it is often wrong. */
export async function parseFile(fileName: string, bytes: Uint8Array): Promise<ParsedFile> {
  if (bytes.length === 0) {
    throw new ImportError(
      "empty",
      "This file is empty. Check that you saved your data before exporting it.",
    );
  }
  if (bytes.length > IMPORT_LIMITS.maxFileBytes) {
    throw new ImportError(
      "too-large",
      `This file is larger than ${IMPORT_LIMITS.maxFileBytes / 1024 / 1024} MB. Remove images or extra sheets, or save the order's sheet as CSV.`,
    );
  }
  const extension = fileName.toLowerCase().split(".").pop() ?? "";
  if (["gsheet", "gdoc"].includes(extension)) {
    throw new ImportError(
      "google-shortcut",
      "This is a shortcut to a Google Sheet, not the sheet itself. In Google Sheets choose File > Download > Microsoft Excel (.xlsx) and upload that file.",
    );
  }
  if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0])) {
    throw extension === "xlsx" || extension === "xlsm"
      ? new ImportError(
          "password-protected",
          "This workbook is password-protected. Remove the password in Excel (File > Info > Protect Workbook), save it and try again.",
        )
      : new ImportError(
          "legacy-xls",
          "This is an older Excel format (.xls). Open it in Excel or Google Sheets, save it as .xlsx and try again.",
        );
  }
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) {
    return { fileName, kind: "xlsx", sheets: await parseXlsx(bytes), notes: [] };
  }
  if (
    looksBinary(bytes) ||
    ["pdf", "docx", "numbers", "ods", "png", "jpg", "jpeg"].includes(extension)
  ) {
    throw new ImportError(
      "unsupported-type",
      "OrderFold reads .xlsx, .csv and .tsv files. Export your order to one of those, or copy the cells and paste them.",
    );
  }
  const text = decodeText(bytes);
  const delimiter = extension === "tsv" ? "\t" : detectDelimiter(text);
  const sheetName = fileName.replace(/\.[^.]+$/, "") || "Sheet";
  return {
    fileName,
    kind: delimiter === "\t" ? "tsv" : "csv",
    sheets: [parseDelimitedText(text, sheetName, delimiter)],
    notes: [],
  };
}

export function parsePasted(text: string): ParsedFile {
  if (text.length > IMPORT_LIMITS.maxFileBytes) {
    throw new ImportError(
      "too-large",
      "That's too much to paste at once. Upload the file instead.",
    );
  }
  // Cells copied from Excel or Google Sheets arrive tab-separated.
  const firstLines = text.split("\n", 5).join("\n");
  const delimiter = firstLines.includes("\t") ? "\t" : undefined;
  return {
    fileName: "Pasted data",
    kind: "paste",
    sheets: [parseDelimitedText(text, "Pasted data", delimiter)],
    notes: [],
  };
}
