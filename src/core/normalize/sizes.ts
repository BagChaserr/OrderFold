import type { SizeSystem } from "../types";
import { collapseSpaces } from "./text";

export interface SizeResult {
  /** The label printed on documents. */
  size: string;
  system: SizeSystem;
  /** Position within a size run. */
  rank: number;
  /** A likely reading that the user has to confirm. */
  suggestion?: string;
}

const LETTER_ORDER = [
  "3XS", "2XS", "XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL", "6XL", "7XL", "8XL", "9XL", "10XL",
]; // prettier-ignore

const WORDS: Record<string, string> = {
  xxxs: "3XS",
  xxs: "2XS",
  xs: "XS",
  xsm: "XS",
  xsmall: "XS",
  extrasmall: "XS",
  s: "S",
  sm: "S",
  sml: "S",
  small: "S",
  m: "M",
  md: "M",
  med: "M",
  medium: "M",
  l: "L",
  lg: "L",
  lrg: "L",
  large: "L",
  xl: "XL",
  xlg: "XL",
  xlarge: "XL",
  extralarge: "XL",
  xxl: "2XL",
  xxlarge: "2XL",
  xxxl: "3XL",
  xxxlarge: "3XL",
  xxxxl: "4XL",
  xxxxxl: "5XL",
  doublexl: "2XL",
  triplexl: "3XL",
};

function letterSize(key: string): string | null {
  if (WORDS[key]) return WORDS[key];
  // 2X, 2XL, 2XLarge. "1X" is a plus size and is not the same as XL, so it is left out.
  const big = /^(\d{1,2})x(?:l|lg|large)?$/.exec(key);
  if (big && Number(big[1]) >= 2 && Number(big[1]) <= 10) return `${Number(big[1])}XL`;
  const small = /^([23])xs(?:mall)?$/.exec(key);
  if (small) return `${small[1]}XS`;
  return null;
}

const INFANT_RANGES = new Set([
  "0-3", "0-6", "3-6", "6-9", "6-12", "9-12", "12-18", "12-24", "18-24",
]); // prettier-ignore

const SYSTEM_BASE: Record<SizeSystem, number> = {
  infant: 0,
  toddler: 1_000,
  youth: 2_000,
  womens: 3_000,
  adult: 4_000,
  tall: 5_000,
  numeric: 6_000,
  combined: 7_000,
  "one-size": 8_000,
  custom: 9_000,
  unknown: 9_500,
};

const rankOf = (system: SizeSystem, position: number) => SYSTEM_BASE[system] + position;
const letterRank = (size: string) => Math.max(0, LETTER_ORDER.indexOf(size)) * 10;

const known = (size: string, system: SizeSystem, position: number): SizeResult => ({
  size,
  system,
  rank: rankOf(system, position),
});

/**
 * Turns a written size into one standard label. Anything it isn't sure about comes back as
 * "unknown" with the original text, sometimes with a suggestion for the user to accept.
 */
export function normalizeSize(input: string, customSizes: readonly string[] = []): SizeResult {
  const original = collapseSpaces(input);
  if (original === "") return { size: "", system: "unknown", rank: rankOf("unknown", 0) };

  const customIndex = customSizes.findIndex(
    (custom) => custom.toLowerCase() === original.toLowerCase(),
  );
  if (customIndex >= 0) return known(customSizes[customIndex]!, "custom", customIndex);

  const lower = original.toLowerCase().replace(/[’`]/g, "'");

  // "2 XL" is either two XL shirts or one 2XL shirt. Only the user knows.
  const counted = /^(\d{1,2})\s+(x+l|x|xl)$/.exec(lower);
  if (counted && Number(counted[1]) >= 2) {
    return {
      size: original,
      system: "unknown",
      rank: rankOf("unknown", 1),
      suggestion: `${Number(counted[1])}XL`,
    };
  }

  // "0-3M" is one infant size. Without this, dropping the dash would read it as 3 months.
  const months = /^(?:infant\s+)?(\d{1,2})\s*[-–/]\s*(\d{1,2})\s*(?:m|mos?|months?)$/.exec(lower);
  if (months) {
    const [from, to] = [Number(months[1]), Number(months[2])];
    if (INFANT_RANGES.has(`${from}-${to}`)) return known(`${from}-${to}M`, "infant", to - 0.5);
    return { size: original, system: "unknown", rank: rankOf("unknown", 4) };
  }

  const compact = lower.replace(/[\s._]/g, "").replace(/-/g, "");
  if (
    /^(os|osfa|osfm|onesize|onesizefitsall|onesizefitsmost|1size|adjustable|unisize)$/.test(compact)
  ) {
    return known("One Size", "one-size", 0);
  }

  // Toddler 2T-6T, infant months.
  const toddler = /^(?:toddler)?([2-6])t$/.exec(compact) ?? /^toddler([2-6])$/.exec(compact);
  if (toddler) return known(`${toddler[1]}T`, "toddler", Number(toddler[1]));
  if (/^(?:nb|newborn)$/.test(compact)) return known("Newborn", "infant", 0);
  const infant = /^(?:infant)?(\d{1,2})(?:m|mo|mos|months?)$/.exec(compact);
  if (infant && [3, 6, 9, 12, 18, 24].includes(Number(infant[1]))) {
    return known(`${Number(infant[1])}M`, "infant", Number(infant[1]));
  }

  // Prefixes and suffixes that name a sizing system.
  let system: SizeSystem = "adult";
  let body = lower;
  const youthWord = /\b(youth|yth|kids?|child(?:ren)?(?:'?s)?|juniors? youth)\b/;
  const womensWord = /\b(wom[ae]n'?s?|ladies'?|lady'?s|wmns|female)\b/;
  const adultWord = /\b(adults?|men'?s?|unisex|mens|adlt)\b/;
  const tallWord = /\b(tall|long tall)\b/;
  let marked = false;
  if (youthWord.test(body)) {
    system = "youth";
    body = body.replace(youthWord, " ");
    marked = true;
  } else if (womensWord.test(body)) {
    system = "womens";
    body = body.replace(womensWord, " ");
    marked = true;
  } else if (adultWord.test(body)) {
    body = body.replace(adultWord, " ");
    marked = true;
  }
  if (tallWord.test(body)) {
    if (system !== "adult") {
      return { size: original, system: "unknown", rank: rankOf("unknown", 2) };
    }
    system = "tall";
    body = body.replace(tallWord, " ");
    marked = true;
  }
  // "S-M" and "S M" are two sizes, not a small.
  const tokens = body.trim().split(/\s*[-–]\s*|\s+/);
  const [first, second] = tokens.slice(-2).map(letterSize);
  if (tokens.length >= 2 && first && second && first !== second) {
    const adjacent = LETTER_ORDER.indexOf(second) === LETTER_ORDER.indexOf(first) + 1;
    if (adjacent && tokens.length === 2 && system === "adult" && /[-–]/.test(body))
      return known(`${first}/${second}`, "combined", letterRank(first));
    return {
      size: original,
      system: "unknown",
      rank: rankOf("unknown", 5),
      ...(adjacent && tokens.length === 2 && system === "adult"
        ? { suggestion: `${first}/${second}` }
        : {}),
    };
  }
  let key = body.replace(/[\s._()-]/g, "");
  if (!marked) {
    const numbered = /^([yw])\s*(\d{1,2}(?:\s*-\s*\d{1,2})?)$/.exec(body.trim());
    // W32 is usually a waist, so only dress-size numbers count as women's.
    if (numbered && (numbered[1] === "y" || Number.parseInt(numbered[2]!, 10) <= 26)) {
      system = numbered[1] === "y" ? "youth" : "womens";
      body = numbered[2]!;
      key = body.replace(/[\s-]/g, "");
    }
    const youthCode = /^y(xs|s|m|l|xl|2xl|sm|md|med|lg)$/.exec(key);
    const adultCode = /^a(xs|s|m|l|xl|[2-6]xl?|sm|md|med|lg)$/.exec(key);
    const womensCode = /^w(xs|s|m|l|xl|[2-6]xl?|sm|md|med|lg)$/.exec(key);
    const tallCode = /^(l|xl|xxl|xxxl|[2-6]xl?|m)t$/.exec(key);
    if (youthCode) [system, key] = ["youth", youthCode[1]!];
    else if (adultCode) key = adultCode[1]!;
    else if (womensCode) [system, key] = ["womens", womensCode[1]!];
    else if (tallCode) [system, key] = ["tall", tallCode[1]!];
  }

  const letter = letterSize(key);
  if (letter) {
    const position = letterRank(letter);
    if (system === "youth") return known(`Y${letter}`, "youth", position);
    if (system === "womens") return known(`W${letter}`, "womens", position);
    if (system === "tall") return known(`${letter}T`, "tall", position);
    return known(letter, "adult", position);
  }

  const waist = /^w?(\d{2})w?\s*[x×/ ]\s*l?(\d{2})l?$/.exec(body.trim());
  if (waist && system === "adult" && Number(waist[1]) >= 24) {
    return known(
      `${waist[1]}x${waist[2]}`,
      "numeric",
      400 + Number(waist[1]) * 4 + Number(waist[2]) / 100,
    );
  }

  const range = /^(\d{1,2})\s*[-/]\s*(\d{1,2})$/.exec(body.trim());
  const single = /^(\d{1,2}(?:\.5)?)$/.exec(body.trim());
  if (range && Number(range[1]) < Number(range[2])) {
    const label = `${Number(range[1])}-${Number(range[2])}`;
    const position = 200 + Number(range[1]);
    if (system === "youth") return known(`Y${label}`, "youth", position);
    if (system === "womens") return known(`W${label}`, "womens", position);
    if (system === "adult") return known(label, "numeric", Number(range[1]) * 2 + 1);
  }
  if (single) {
    const label = String(Number(single[1]));
    const position = 200 + Number(label);
    if (system === "youth") return known(`Y${label}`, "youth", position);
    if (system === "womens") return known(`W${label}`, "womens", position);
    if (system === "adult") return known(label, "numeric", Number(label) * 2);
  }
  // Fitted caps and socks: S/M, L/XL.
  const pair = /^([a-z0-9 -]+)\/([a-z0-9 -]+)$/.exec(body.trim());
  if (pair && system === "adult") {
    const smaller = letterSize(pair[1]!.replace(/[\s-]/g, ""));
    const larger = letterSize(pair[2]!.replace(/[\s-]/g, ""));
    if (smaller && larger && LETTER_ORDER.indexOf(larger) === LETTER_ORDER.indexOf(smaller) + 1) {
      return known(`${smaller}/${larger}`, "combined", letterRank(smaller));
    }
  }

  const result: SizeResult = { size: original, system: "unknown", rank: rankOf("unknown", 3) };
  if (/^1x(l|lg|large)$/.test(key) && system === "adult") result.suggestion = "XL";
  return result;
}

const cache = new Map<string, SizeResult>();

/** Sorting and labels for sizes that were already normalized. */
export function describeSize(size: string): SizeResult {
  let result = cache.get(size);
  if (!result) {
    result = normalizeSize(size);
    if (cache.size > 5_000) cache.clear();
    cache.set(size, result);
  }
  return result;
}

export function compareSizes(a: string, b: string): number {
  return (
    describeSize(a).rank - describeSize(b).rank || a.localeCompare(b, "en-US", { numeric: true })
  );
}

export const COMMON_SIZES = [
  "YXS", "YS", "YM", "YL", "YXL", "XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL",
  "WS", "WM", "WL", "WXL", "LT", "XLT", "2XLT", "One Size",
]; // prettier-ignore
