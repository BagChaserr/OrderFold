/** Hard limits applied before and during parsing. */
export const IMPORT_LIMITS = {
  maxFileBytes: 10 * 1024 * 1024,
  /** Total bytes an .xlsx may expand to. Stops decompression bombs. */
  maxUncompressedBytes: 150 * 1024 * 1024,
  maxZipEntries: 2_000,
  maxRows: 20_000,
  maxColumns: 200,
  maxCells: 600_000,
  maxCellLength: 5_000,
  maxSheets: 50,
  maxItems: 25_000,
} as const;

export type ImportErrorCode =
  | "empty"
  | "too-large"
  | "unsupported-type"
  | "legacy-xls"
  | "password-protected"
  | "corrupt"
  | "unsafe-archive"
  | "too-many-rows"
  | "too-many-columns"
  | "too-many-cells"
  | "cell-too-long"
  | "too-many-items"
  | "google-shortcut";

/** An expected problem with the user's file. `message` is written for the user. */
export class ImportError extends Error {
  constructor(
    readonly code: ImportErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ImportError";
  }
}
