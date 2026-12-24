export type QuantityProblem = "missing" | "invalid" | "negative" | "decimal" | "large";

export interface QuantityResult {
  value: number | null;
  problem?: QuantityProblem;
  /** A likely reading the user has to confirm. */
  suggestion?: number;
}

const WORDS = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
]; // prettier-ignore

export const MAX_LINE_QUANTITY = 100_000;

export function parseQuantity(input: string): QuantityResult {
  const text = input.trim();
  if (text === "") return { value: null, problem: "missing" };
  const grouped = /^[+]?\d{1,3}(,\d{3})+(\.0+)?$/.test(text) ? text.replace(/,/g, "") : text;
  if (/^[+]?\d+(\.0+)?$/.test(grouped)) {
    const value = Number(grouped);
    if (value > MAX_LINE_QUANTITY) return { value: null, problem: "large" };
    return { value };
  }
  if (/^[-−–]\s*\d+(\.\d+)?$/.test(text) || /^\(\d+(\.\d+)?\)$/.test(text)) {
    return { value: null, problem: "negative" };
  }
  if (/^\d*[.,]\d+$/.test(text)) return { value: null, problem: "decimal" };
  const loose = /^(?:x\s*)?(\d{1,5})\s*(?:x|ea|each|pcs?|pieces?|shirts?|units?|qty)?\.?$/i.exec(
    text,
  );
  if (loose) return { value: null, problem: "invalid", suggestion: Number(loose[1]) };
  const word = WORDS.indexOf(text.toLowerCase());
  if (word > 0) return { value: null, problem: "invalid", suggestion: word };
  return { value: null, problem: "invalid" };
}
