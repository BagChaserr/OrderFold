import { compareSizes, normalizeSize } from "../normalize/sizes";
import { collapseSpaces } from "../normalize/text";

export interface SizeCount {
  size: string;
  count: number;
}

export interface SizeTally {
  sizes: SizeCount[];
  total: number;
  /** Entries left out of the total because their size isn't certain. */
  unclear: { text: string; suggestion: string | null }[];
}

/** "L x 3", "L: 3" or a size and a number copied from two spreadsheet columns. */
const WITH_COUNT = /^(.*\S)\s*(?:[:=×]|\bx\b|\t)\s*(\d{1,5})$/i;

/** Counts a pasted list of sizes, one per line or separated by commas. */
export function tallySizes(text: string): SizeTally {
  const counts = new Map<string, number>();
  const unclear: SizeTally["unclear"] = [];
  for (const entry of text.split(/[\n\r,;]+/)) {
    const line = entry.trim();
    if (line === "") continue;
    const parts = WITH_COUNT.exec(line);
    const label = collapseSpaces(parts ? parts[1]! : line);
    const result = normalizeSize(label);
    if (result.system === "unknown") {
      unclear.push({ text: line, suggestion: result.suggestion ?? null });
      continue;
    }
    counts.set(result.size, (counts.get(result.size) ?? 0) + (parts ? Number(parts[2]) : 1));
  }
  const sizes = [...counts]
    .map(([size, count]) => ({ size, count }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => compareSizes(a.size, b.size));
  return { sizes, total: sizes.reduce((sum, entry) => sum + entry.count, 0), unclear };
}

/**
 * Splits a whole number by share so the parts always add up to it exactly. Leftovers go to the
 * largest remainders, and to the larger share when those tie.
 */
export function splitByShare(total: number, shares: number[]): number[] {
  const sum = shares.reduce((acc, share) => acc + Math.max(0, share), 0);
  if (sum <= 0 || total <= 0) return shares.map(() => 0);
  const exact = shares.map((share) => (Math.max(0, share) / sum) * total);
  const parts = exact.map(Math.floor);
  const order = exact
    .map((value, index) => ({ index, rest: value - Math.floor(value) }))
    .sort((a, b) => b.rest - a.rest || shares[b.index]! - shares[a.index]!);
  let left = total - parts.reduce((acc, part) => acc + part, 0);
  for (const { index } of order) {
    if (left <= 0) break;
    parts[index]! += 1;
    left -= 1;
  }
  return parts;
}

export interface ShirtPlan {
  extras: number;
  total: number;
  sizes: SizeCount[];
}

/** People, plus a margin for late orders and misprints, split across sizes. */
export function planShirts(
  people: number,
  extraPercent: number,
  curve: { size: string; share: number }[],
): ShirtPlan {
  const extras = Math.ceil((people * extraPercent) / 100 - 1e-9);
  const total = people + extras;
  const parts = splitByShare(
    total,
    curve.map((entry) => entry.share),
  );
  return {
    extras,
    total,
    sizes: curve.map((entry, index) => ({ size: entry.size, count: parts[index]! })),
  };
}
