import { Unzip, UnzipInflate } from "fflate";
import { ImportError, IMPORT_LIMITS } from "./limits";

const unsafe = () =>
  new ImportError(
    "unsafe-archive",
    "This Excel file expands to far more data than a normal order, so it was not opened. Save it as CSV and try again.",
  );

/**
 * Inflates every entry in small pieces and counts the real output, ignoring the sizes the archive
 * claims. Runs before ExcelJS sees the file, because ExcelJS would inflate it all into memory.
 */
export function assertSafeZip(
  bytes: Uint8Array,
  limits: { maxUncompressedBytes: number; maxZipEntries: number } = IMPORT_LIMITS,
): string[] {
  const names: string[] = [];
  let total = 0;
  let failure: unknown = null;

  const unzip = new Unzip((file) => {
    if (failure) return;
    names.push(file.name);
    if (names.length > limits.maxZipEntries) {
      failure = unsafe();
      return;
    }
    file.ondata = (error, chunk) => {
      if (failure) return;
      if (error) {
        failure = error;
        return;
      }
      total += chunk.length;
      if (total > limits.maxUncompressedBytes) {
        failure = unsafe();
        file.terminate();
      }
    };
    file.start();
  });
  unzip.register(UnzipInflate);

  const step = 16 * 1024;
  try {
    for (let offset = 0; offset < bytes.length && !failure; offset += step) {
      unzip.push(bytes.subarray(offset, offset + step), offset + step >= bytes.length);
    }
  } catch (error) {
    failure ??= error;
  }
  if (failure instanceof ImportError) throw failure;
  if (failure || names.length === 0) {
    throw new ImportError(
      "corrupt",
      "This Excel file is damaged or incomplete. Open it in Excel or Google Sheets, save a new copy and try again.",
    );
  }
  return names;
}
