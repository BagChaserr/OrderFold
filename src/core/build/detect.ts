import type {
  ColumnRole,
  FieldKey,
  ImportConfig,
  LayoutKind,
  ProductAttr,
  RawSheet,
} from "../types";
import { FIELD_KEYS } from "../types";
import { normalizeSize } from "../normalize/sizes";
import { collapseSpaces, isBlankWord, looseKey } from "../normalize/text";
import { FIELDS } from "./fields";

const SYNONYMS = new Map<string, FieldKey>();
for (const field of FIELD_KEYS) {
  for (const word of FIELDS[field].synonyms) {
    const key = looseKey(word);
    if (!SYNONYMS.has(key)) SYNONYMS.set(key, field);
  }
}

export interface ColumnGuess {
  role: ColumnRole;
  /** "sure" matched a known name, "likely" was inferred, "none" needs the user. */
  confidence: "sure" | "likely" | "none";
}

export interface Detection {
  config: ImportConfig;
  guesses: ColumnGuess[];
  headers: string[];
  /** True when the layout or columns can't be worked out without the user. */
  needsHelp: boolean;
  reasons: string[];
  /** Fields where blanks look like "same as above". Offered to the user, never applied here. */
  fillDownSuggestion: FieldKey[];
}

function headerWords(header: string): string {
  // Google Forms headers carry instructions: "T-shirt size (adult sizes only)".
  return collapseSpaces(header.replace(/\([^)]*\)|\[[^\]]*\]/g, " ").replace(/[?:*]+/g, " "));
}

export function matchField(header: string): FieldKey | null {
  const direct = SYNONYMS.get(looseKey(header)) ?? SYNONYMS.get(looseKey(headerWords(header)));
  if (direct) return direct;
  if (/^#$/.test(header.trim())) return "number";
  if (/^(jersey|player|back|uniform)\s*#$/i.test(header.trim())) return "number";
  if (/^(order|invoice|po)\s*#$/i.test(header.trim())) return "orderRef";
  if (/^(style|item)\s*#$/i.test(header.trim())) return "style";
  return null;
}

const ATTR_WORDS: [RegExp, ProductAttr][] = [
  [/\s*[-–:]?\s*(?:sizes?|sz)$/i, "size"],
  [/\s*[-–:]?\s*(?:qty|quantity|count|amount|how many)$/i, "quantity"],
  [/\s*[-–:]?\s*(?:colou?rs?|clr)$/i, "color"],
  [/\s*[-–:]?\s*(?:design|logo|artwork)$/i, "design"],
];
const GENERIC_PRODUCTS = new Set(
  ["", "apparel", "garment", "item", "adult", "youth", "product", "what", "order", "total", "your", "print", "front", "back"], // prettier-ignore
);

/** "Hoodie Size" -> Hoodie + size. Generic words such as "Garment Size" don't name a product. */
export function matchProductColumn(header: string): { product: string; attr: ProductAttr } | null {
  const text = headerWords(header);
  for (const [pattern, attr] of ATTR_WORDS) {
    if (!pattern.test(text)) continue;
    const product = text.replace(pattern, "").trim();
    if (GENERIC_PRODUCTS.has(product.toLowerCase())) return null;
    return { product, attr };
  }
  return null;
}

export function matchSizeHeader(header: string): string | null {
  const text = headerWords(header).replace(/\s*(?:qty|quantity)$/i, "");
  if (text === "" || text.length > 18) return null;
  // Sizes with two possible meanings keep their own column, so the user is asked about them.
  if (
    /^1\s*x(?:l|lg|large)?$/i.test(text) ||
    /^\d{1,2}\s*-\s*\d{1,2}\s*(?:m|mos?|months?)$/i.test(text)
  )
    return normalizeSize(text).size;
  const result = normalizeSize(text);
  if (result.system === "unknown")
    return result.suggestion && /^\d/.test(text) ? result.suggestion : null;
  return result.size;
}

function headerScore(cells: string[], next: string[][]): number {
  const filled = cells.filter((cell) => cell !== "");
  if (filled.length < 2) return 0;
  let score = 0;
  let matches = 0;
  let sizes = 0;
  for (const cell of filled) {
    if (matchField(cell) || matchProductColumn(cell)) {
      score += 3;
      matches += 1;
    } else if (matchSizeHeader(cell)) {
      // In a data row a size stands alone; in a grid header several sit side by side.
      score += 1;
      sizes += 1;
    } else if (/^\d+([.,]\d+)?$/.test(cell) || cell.includes("@")) {
      score -= 2;
    } else {
      score += 0.25;
    }
  }
  if (new Set(filled.map((cell) => cell.toLowerCase())).size === filled.length) score += 0.5;
  const widest = Math.max(0, ...next.map((row) => row.filter(Boolean).length));
  if (widest > 0 && filled.length >= widest * 0.6) score += 1;
  // "Maya, 12, L" holds two sizes by accident, so a heading of sizes alone needs three.
  return matches > 0 || sizes >= 3 ? score : 0;
}

export function detectHeaderRow(sheet: RawSheet): number {
  let best = { row: -1, score: 0 };
  let dataBelow = false;
  const limit = Math.min(sheet.rows.length, 25);
  for (let index = 0; index < limit; index += 1) {
    const cells = sheet.rows[index]!.map((cell) => cell.text);
    const next = sheet.rows.slice(index + 1, index + 6).map((row) => row.map((cell) => cell.text));
    const score = headerScore(cells, next);
    // Ties go to the earliest row, so a repeated header further down never wins. Neither does a
    // second table's header, because the rows between the two would be lost.
    if (score > best.score + 0.01 && !(best.score >= 3 && dataBelow)) {
      best = { row: index, score };
      dataBelow = false;
    } else if (best.score >= 3) {
      const width = sheet.rows[best.row]!.filter((cell) => cell.text !== "").length;
      const filled = cells.filter(Boolean).length;
      if (width >= 3 && filled >= Math.max(2, width * 0.6)) dataBelow = true;
    }
  }
  return best.score >= 3 ? best.row : -1;
}

export const columnLetter = (index: number): string => {
  let value = index + 1;
  let letters = "";
  while (value > 0) {
    const remainder = (value - 1) % 26;
    letters = String.fromCharCode(65 + remainder) + letters;
    value = Math.floor((value - 1) / 26);
  }
  return letters;
};

export const sheetWidth = (sheet: RawSheet): number =>
  sheet.rows.reduce((width, row) => Math.max(width, row.length), 0);

export function readHeaders(sheet: RawSheet, headerRow: number): string[] {
  const width = sheetWidth(sheet);
  const row = headerRow >= 0 ? (sheet.rows[headerRow] ?? []) : [];
  return Array.from({ length: width }, (_, index) => collapseSpaces(row[index]?.text ?? ""));
}

function columnValues(sheet: RawSheet, headerRow: number, column: number, limit = 200): string[] {
  const values: string[] = [];
  for (let row = headerRow + 1; row < sheet.rows.length && values.length < limit; row += 1) {
    const text = sheet.rows[row]?.[column]?.text ?? "";
    if (text !== "") values.push(text);
  }
  return values;
}

const share = (values: string[], test: (value: string) => boolean): number =>
  values.length === 0 ? 0 : values.filter(test).length / values.length;

const isKnownSize = (value: string) => normalizeSize(value).system !== "unknown";
const isWholeNumber = (value: string) => /^\d{1,5}(\.0+)?$/.test(value);

/** Works out layout, header row and columns. Everything it returns can be changed by the user. */
export function detectImport(
  sheet: RawSheet,
  forced?: { headerRow?: number; layout?: LayoutKind },
): Detection {
  const headerRow = forced?.headerRow ?? detectHeaderRow(sheet);
  const headers = readHeaders(sheet, headerRow);
  const reasons: string[] = [];

  const sizeColumns = headers.map((header) => (headerRow >= 0 ? matchSizeHeader(header) : null));
  const productColumns = headers.map((header) => matchProductColumn(header));
  const fields = headers.map((header) => (header === "" ? null : matchField(header)));

  const bareProducts = new Set<number>();

  const gridColumns = sizeColumns.filter(
    (size, index) =>
      size !== null &&
      !fields[index] &&
      share(
        columnValues(sheet, headerRow, index),
        (value) => isWholeNumber(value) || isBlankWord(value),
      ) >= 0.8,
  ).length;
  // "Hoodie | T-Shirt | Hat" with sizes in the cells: the header is the product itself.
  headers.forEach((header, index) => {
    if (header === "" || productColumns[index] || (fields[index] && fields[index] !== "product"))
      return;
    const values = columnValues(sheet, headerRow, index).filter((value) => !isBlankWord(value));
    if (share(values, (value) => isKnownSize(value) && !/^\d+$/.test(value)) >= 0.7) {
      bareProducts.add(index);
    }
  });
  if (bareProducts.size + new Set(productColumns.map((match) => match?.product)).size - 1 >= 2) {
    for (const index of bareProducts) {
      productColumns[index] = { product: headers[index]!, attr: "size" };
      fields[index] = null;
    }
  }
  // "Style" means the garment itself when nothing else names it and its values are words.
  const styleAt = headers.findIndex((header) => looseKey(header) === "style");
  if (
    styleAt >= 0 &&
    !fields.includes("product") &&
    share(columnValues(sheet, headerRow, styleAt), (value) => /\d{3,}/.test(value)) < 0.3
  ) {
    fields[styleAt] = "product";
  }
  const products = new Set(
    productColumns.flatMap((match) => (match ? [match.product.toLowerCase()] : [])),
  );
  const hasPersonalization = fields.includes("number") || fields.includes("printedName");
  const hasProductField = fields.includes("product");

  let layout: LayoutKind;
  if (forced?.layout) layout = forced.layout;
  else if (gridColumns >= 2) layout = "matrix";
  else if (products.size >= 2 && !hasProductField) layout = "multi";
  else if (hasPersonalization && !hasProductField) layout = "roster";
  else layout = "rows";

  const used = new Set<FieldKey>();
  const guesses: ColumnGuess[] = headers.map((header, index) => {
    const values = columnValues(sheet, headerRow, index, 50);
    if (header === "" && values.length === 0)
      return { role: { kind: "ignore" }, confidence: "sure" };

    if (layout === "matrix" && sizeColumns[index] && !fields[index]) {
      return { role: { kind: "size", size: sizeColumns[index]! }, confidence: "sure" };
    }
    const product = productColumns[index];
    if (product && (layout === "multi" || layout === "roster")) {
      return {
        role: { kind: "product", ...product },
        confidence: layout === "multi" ? "likely" : "sure",
      };
    }
    let field = fields[index] ?? null;
    // "Shirt Size" and "Shirt Color" are ordinary size and color columns when only one product exists.
    if (!field && product) field = product.attr;
    // "Player" names a person and "Player Name" the print, unless there is no other name column.
    if (
      field === "printedName" &&
      looseKey(header) === "playername" &&
      !fields.some((other, at) => at !== index && (other === "name" || other === "firstName"))
    ) {
      field = "name";
    }
    if (field === "product" && looseKey(header) === "shirt" && share(values, isKnownSize) > 0.7)
      field = "size";
    if (
      field === "number" &&
      hasProductField &&
      looseKey(header) === "number" &&
      !fields.includes("quantity") &&
      !fields.includes("printedName")
    ) {
      // "Number" beside products with no quantity column could be either one.
      reasons.push(`“${header}” could be a jersey number or a quantity.`);
      used.add(field);
      return { role: { kind: "field", field }, confidence: "none" };
    }
    if (field && !used.has(field)) {
      used.add(field);
      return { role: { kind: "field", field }, confidence: fields[index] ? "sure" : "likely" };
    }
    if (field === "design" && !used.has("design2")) {
      used.add("design2");
      return { role: { kind: "field", field: "design2" }, confidence: "likely" };
    }
    if (header === "" && values.length > 0) {
      return {
        role: { kind: "custom", label: `Column ${columnLetter(index)}` },
        confidence: "none",
      };
    }
    // Unrecognized columns are kept as custom fields, so their data isn't lost.
    return { role: { kind: "custom", label: header }, confidence: "none" };
  });

  // With no usable headers, a column full of sizes is still recognizable.
  const hasSize = guesses.some(
    ({ role }) =>
      role.kind === "size" ||
      (role.kind === "field" && role.field === "size") ||
      (role.kind === "product" && role.attr === "size"),
  );
  if (!hasSize && layout !== "matrix") {
    const candidate = guesses.findIndex(
      ({ role, confidence }, index) =>
        role.kind === "custom" &&
        confidence === "none" &&
        share(
          columnValues(sheet, headerRow, index),
          (value) => isKnownSize(value) && !/^\d+$/.test(value),
        ) >= 0.8,
    );
    if (candidate >= 0) {
      guesses[candidate] = { role: { kind: "field", field: "size" }, confidence: "likely" };
    } else {
      reasons.push("No size column was found.");
    }
  }
  if (layout === "matrix") {
    guesses.forEach(({ role, confidence }, index) => {
      if (role.kind !== "custom" || confidence !== "none") return;
      const values = columnValues(sheet, headerRow, index).filter((value) => !isBlankWord(value));
      if (values.length > 0 && share(values, isWholeNumber) >= 0.8) {
        reasons.push(
          `“${role.label}” holds numbers but isn't a size OrderFold knows. If it is a size, choose Size for that column, or its garments won't be counted.`,
        );
      }
    });
  }
  if (headerRow < 0) reasons.push("No header row was found, so the columns need names.");
  const names = headers.filter(Boolean).map((header) => header.toLowerCase());
  const repeated = [...new Set(names.filter((name, index) => names.indexOf(name) !== index))];
  if (repeated.length > 0) {
    reasons.push(
      `More than one column is called “${repeated[0]}”. Check that each one is mapped correctly.`,
    );
  }

  const config: ImportConfig = {
    layout,
    headerRow,
    columns: guesses.map((guess) => guess.role),
    defaults: {},
    fillDown: [],
    personalizedProducts: null,
  };
  if (!describesProduct(config)) {
    reasons.push("No product column was found. Type the product name to use for every row.");
  }

  return {
    config,
    guesses,
    headers,
    needsHelp: reasons.length > 0,
    reasons,
    fillDownSuggestion: suggestFillDown(sheet, config),
  };
}

export function describesProduct(config: ImportConfig): boolean {
  return (
    Boolean(config.defaults.product) ||
    config.columns.some(
      (role) => role.kind === "product" || (role.kind === "field" && role.field === "product"),
    )
  );
}

/** Names left blank under the first row of a person's order. */
function suggestFillDown(sheet: RawSheet, config: ImportConfig): FieldKey[] {
  if (config.layout !== "rows" && config.layout !== "matrix") return [];
  const suggestions: FieldKey[] = [];
  for (const field of ["name", "orderRef", "email", "phone", "team", "product"] as const) {
    const column = config.columns.findIndex(
      (role) => role.kind === "field" && role.field === field,
    );
    if (column < 0) continue;
    let blanks = 0;
    let filled = 0;
    let startsFilled = false;
    for (const row of sheet.rows.slice(config.headerRow + 1)) {
      const others = row.filter((cell, index) => index !== column && cell.text !== "").length;
      if (others < 2 || /total/i.test(row.map((cell) => cell.text).join(" "))) continue;
      if ((row[column]?.text ?? "") === "") blanks += 1;
      else {
        if (filled === 0 && blanks === 0) startsFilled = true;
        filled += 1;
      }
    }
    const limit = field === "name" || field === "product" ? 0.2 : 0.3;
    if (startsFilled && blanks > 0 && blanks / (blanks + filled) >= limit && filled > 0)
      suggestions.push(field);
  }
  // Email is often genuinely missing, so it is only suggested together with the name.
  return suggestions.includes("name")
    ? suggestions
    : suggestions.filter((field) => field === "product" || field === "team");
}
