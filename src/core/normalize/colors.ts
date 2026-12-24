import { collapseSpaces } from "./text";

/** Abbreviations with exactly one reasonable meaning, and the US/UK spelling of gray. */
const WORD_ALIASES: Record<string, string> = {
  blk: "Black",
  wht: "White",
  nvy: "Navy",
  grey: "Gray",
  gry: "Gray",
  hthr: "Heather",
  htr: "Heather",
  chrcl: "Charcoal",
};

const capitalize = (word: string): string =>
  word.length === 0
    ? word
    : word[0]!.toLocaleUpperCase("en-US") + word.slice(1).toLocaleLowerCase("en-US");

/**
 * Standardizes case, spacing and a short list of abbreviations. Different color names are never
 * merged here: "Navy" and "Navy Blue" stay apart until the user says they are the same.
 */
export function normalizeColor(input: string): string {
  const text = collapseSpaces(input).replace(/\s*\/\s*/g, "/");
  if (text === "") return "";
  return text
    .split(/([\s/-])/)
    .map((part) => {
      if (/^[\s/-]$/.test(part)) return part;
      const alias = WORD_ALIASES[part.toLowerCase().replace(/\.$/, "")];
      if (alias) return alias;
      // Codes such as "PMS" or "18C" keep their capitals.
      if (/\d/.test(part) || (/^[A-Z]{2,3}$/.test(part) && text !== text.toUpperCase()))
        return part;
      return capitalize(part);
    })
    .join("");
}

/** Words that change shade but not family; used only to suggest a possible match. */
const FILLER = new Set(["blue", "color", "solid"]);

export function similarColors(a: string, b: string): boolean {
  const words = (value: string) =>
    value
      .toLowerCase()
      .split(/[\s/-]+/)
      .filter(Boolean);
  const left = words(a);
  const right = words(b);
  const strip = (list: string[]) => {
    const kept = list.filter((word) => !FILLER.has(word));
    return kept.length > 0 ? kept : list;
  };
  return strip(left).join(" ") === strip(right).join(" ");
}
