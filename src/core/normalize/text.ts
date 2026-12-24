export const collapseSpaces = (value: string): string => value.replace(/\s+/g, " ").trim();

/** Case and accent-insensitive key for comparing people's names. Punctuation is kept. */
export const nameKey = (value: string): string =>
  collapseSpaces(value).normalize("NFC").toLocaleLowerCase("en-US");

/** Letters and digits only. "T-Shirt", "T Shirt" and "tshirt" share a key; "Tee" does not. */
export const looseKey = (value: string): string =>
  value
    .normalize("NFC")
    .toLocaleLowerCase("en-US")
    .replace(/[^\p{L}\p{N}]+/gu, "");

const BLANK_WORDS = new Set(["", "-", "--", "–", "—", "n/a", "na", "none", "null", "#n/a"]);

/** Cells people type to mean "nothing here". */
export const isBlankWord = (value: string): boolean => BLANK_WORDS.has(value.trim().toLowerCase());

/** Sorts "Team 2" before "Team 10" and is stable across machines. */
const collator = new Intl.Collator("en-US", { numeric: true, sensitivity: "base" });
export const compareText = (a: string, b: string): number =>
  collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);

export function editDistance(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  // Optimal string alignment, so the swapped letters in "Balck" count as one edit.
  const rows: number[][] = [Array.from({ length: b.length + 1 }, (_, index) => index)];
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    let lowest = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(rows[i - 1]![j]! + 1, row[j - 1]! + 1, rows[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, rows[i - 2]![j - 2]! + 1);
      }
      row.push(value);
      lowest = Math.min(lowest, value);
    }
    if (lowest > max) return max + 1;
    rows.push(row);
  }
  return rows[a.length]![b.length]!;
}

/** FNV-1a. Used for stable ids, never for security. */
export function hashText(value: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x1000193;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 0x01000193);
    h2 = Math.imul(h2 ^ code, 0x85ebca6b);
  }
  return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
}
