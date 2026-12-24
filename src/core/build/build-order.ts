import type {
  ControlTotal,
  Decoration,
  FieldKey,
  ImportConfig,
  Issue,
  OrderItem,
  ProductAttr,
  RawSheet,
  RowLedgerEntry,
} from "../types";
import { ImportError, IMPORT_LIMITS } from "../import/limits";
import { normalizeColor } from "../normalize/colors";
import { parseQuantity } from "../normalize/quantity";
import { normalizeSize } from "../normalize/sizes";
import { collapseSpaces, hashText, isBlankWord, looseKey, nameKey } from "../normalize/text";
import { columnLetter, readHeaders } from "./detect";

export interface BuildResult {
  items: OrderItem[];
  ledger: RowLedgerEntry[];
  controlTotals: ControlTotal[];
  importIssues: Issue[];
}

export function emptyItem(id: string): OrderItem {
  return {
    id, sourceRow: null, sourceColumn: null, raw: {}, name: "", orderRef: "", email: "", phone: "",
    household: "", team: "", group: "", department: "", pickup: "", shipping: "", paid: "",
    product: "", brand: "", style: "", sku: "", color: "", size: "", quantity: 1, decorations: [],
    printedName: "", number: "", notes: "", custom: {}, excluded: false, excludedReason: "",
  }; // prettier-ignore
}

const TOTAL_LABEL =
  /^(?:grand|order|overall|sub|size)?[\s-]*totals?(?:\s*(?:qty|quantity|pieces|garments|shirts|items))?\s*:?$/i;
/** "Team Total" or "All colors total": a total only when its numbers prove it. */
const LOOSE_TOTAL = /^(?:\S+\s+){1,4}totals?\s*:?$/i;
const isMoney = (value: string) => /^-?\s*[$€£]\s*[\d,]+(\.\d+)?$/.test(value);
const isNumeric = (value: string) => /^[\d,]+(\.\d+)?$/.test(value);

interface ProductColumns {
  product: string;
  columns: Partial<Record<ProductAttr, number>>;
  firstColumn: number;
}

function groupProducts(config: ImportConfig): ProductColumns[] {
  const groups = new Map<string, ProductColumns>();
  config.columns.forEach((role, index) => {
    if (role.kind !== "product") return;
    let key = looseKey(role.product);
    // "Hoodie Size" and "Hoodie Size" again are two separate hoodies for one person.
    let copy = 1;
    while (groups.get(key)?.columns[role.attr] !== undefined) {
      copy += 1;
      key = `${looseKey(role.product)}#${copy}`;
    }
    const group = groups.get(key) ?? { product: role.product, columns: {}, firstColumn: index };
    group.columns[role.attr] = index;
    groups.set(key, group);
  });
  return [...groups.values()];
}

function splitDecorations(design: string, method: string, location: string): Decoration[] {
  const parts = (value: string) =>
    value
      .split(/\s*[;|\n]\s*/)
      .map(collapseSpaces)
      .filter(Boolean);
  const designs = parts(design);
  const methods = parts(method);
  const locations = parts(location);
  const count = Math.max(designs.length, locations.length, methods.length);
  return Array.from({ length: count }, (_, index) => ({
    // One design in several places repeats the design, and one method covers them all.
    design: designs[index] ?? (designs.length === 1 ? designs[0]! : ""),
    method: methods[index] ?? (methods.length === 1 ? methods[0]! : ""),
    location: locations[index] ?? "",
  }));
}

export function buildItems(sheet: RawSheet, config: ImportConfig): BuildResult {
  const headers = readHeaders(sheet, config.headerRow);
  const items: OrderItem[] = [];
  const ledger: RowLedgerEntry[] = [];
  const controlTotals: ControlTotal[] = [];
  const importIssues: Issue[] = [];
  const formulaRows = new Set<number>();
  const formulaNoValue = new Set<number>();
  const errorRows = new Set<number>();
  const mergedRows = new Set<number>();
  const skippedAbove: number[] = [];
  const blankRows: number[] = [];
  const emptyPeople: { row: number; name: string }[] = [];

  const fieldColumns = new Map<FieldKey, number>();
  const customColumns: { column: number; label: string }[] = [];
  const sizeColumns: { column: number; size: string }[] = [];
  config.columns.forEach((role, index) => {
    if (role.kind === "field" && !fieldColumns.has(role.field)) fieldColumns.set(role.field, index);
    if (role.kind === "field" && fieldColumns.get(role.field) !== index) {
      customColumns.push({
        column: index,
        label: headers[index] || `Column ${columnLetter(index)}`,
      });
    }
    if (role.kind === "custom") customColumns.push({ column: index, label: role.label });
    if (role.kind === "size") sizeColumns.push({ column: index, size: role.size });
  });
  const seenLabels = new Map<string, number>();
  for (const custom of customColumns) {
    const count = (seenLabels.get(custom.label) ?? 0) + 1;
    seenLabels.set(custom.label, count);
    if (count > 1) custom.label = `${custom.label} (${count})`;
  }
  const productGroups = groupProducts(config);
  const usesProductColumns =
    (config.layout === "multi" || config.layout === "roster") && productGroups.length > 0;
  const personalized = config.personalizedProducts?.map(looseKey) ?? null;
  const headerSignature = headers.map((header) => header.toLowerCase()).join("\u0001");

  const lastFilled = new Map<FieldKey, string>();
  let sectionStart = 0;
  let sectionTotal = 0;
  let runningTotal = 0;

  const lastRow = sheet.rows.length - 1;
  // Sizes and names can repeat down a merged cell. A count can't: it was written only once.
  const countColumns = new Set(
    config.columns.flatMap((role, column) =>
      role.kind === "size" ||
      (role.kind === "product" && role.attr === "quantity") ||
      (role.kind === "field" && (role.field === "quantity" || role.field === "rowTotal"))
        ? [column]
        : [],
    ),
  );
  for (let index = 0; index <= lastRow; index += 1) {
    const row = index + 1;
    const cells = sheet.rows[index]!.map((cell, column) =>
      cell.merged && index > config.headerRow && countColumns.has(column)
        ? { ...cell, text: `${cell.text} (merged cell)`, repeated: true }
        : { ...cell, repeated: false },
    );
    const text = cells
      .map((cell) => cell.text)
      .filter(Boolean)
      .join(" | ")
      .slice(0, 300);
    const log = (status: RowLedgerEntry["status"], count = 0) =>
      ledger.push({ row, status, items: count, text });

    if (text === "" && !cells.some((cell) => cell.problem)) {
      log("blank");
      if (index > config.headerRow && index < lastRow) blankRows.push(row);
      continue;
    }
    if (index < config.headerRow) {
      log("before-header");
      if (cells.filter((cell) => cell.text !== "" && !cell.merged).length >= 3)
        skippedAbove.push(row);
      continue;
    }
    if (index === config.headerRow) {
      log("header");
      continue;
    }
    const signature = Array.from({ length: headers.length }, (_, column) =>
      collapseSpaces(cells[column]?.text ?? "").toLowerCase(),
    ).join("\u0001");
    if (config.headerRow >= 0 && signature === headerSignature) {
      log("repeated-header");
      continue;
    }

    cells.forEach((cell, column) => {
      if (config.columns[column]?.kind === "ignore") return;
      if (cell.formula) formulaRows.add(row);
      if (cell.problem === "no-saved-value") formulaNoValue.add(row);
      if (cell.problem === "error-value") errorRows.add(row);
      if (cell.repeated) mergedRows.add(row);
    });

    const rawAt = (column: number | undefined): string =>
      column === undefined ? "" : (cells[column]?.text ?? "");
    const valueAt = (column: number | undefined): string =>
      column === undefined || cells[column]?.problem ? "" : (cells[column]?.text ?? "");

    // --- Totals written in the sheet are checked, never counted as garments.
    const filled = cells
      .map((cell, column) => ({ text: cell.text, column }))
      .filter((cell) => cell.text !== "");
    const readTotal = (column: number | undefined) =>
      column !== undefined && isNumeric(cells[column]?.text ?? "")
        ? Number(cells[column]!.text.replace(/,/g, ""))
        : null;
    const writtenTotal = (): number | null => {
      const direct =
        readTotal(fieldColumns.get("quantity")) ?? readTotal(fieldColumns.get("rowTotal"));
      if (direct !== null) return direct;
      const parts = sizeColumns.map(({ column }) => readTotal(column));
      if (parts.some((part) => part !== null))
        return parts.reduce<number>((sum, part) => sum + (part ?? 0), 0);
      const numbers = filled.filter((cell) => isNumeric(cell.text));
      return numbers.length === 1 ? Number(numbers[0]!.text.replace(/,/g, "")) : null;
    };
    const isTotalLabel = (value: string): boolean => {
      if (TOTAL_LABEL.test(value)) return true;
      if (!LOOSE_TOTAL.test(value)) return false;
      const written = writtenTotal();
      return written !== null && (written === runningTotal || written === sectionTotal);
    };
    const labelled = filled.some((cell) => isTotalLabel(cell.text));
    const quantityColumn = fieldColumns.get("quantity");
    const unlabelledTotal =
      index === lastRow &&
      items.length > 1 &&
      filled.length === 1 &&
      filled[0]!.column === quantityColumn &&
      Number(filled[0]!.text.replace(/,/g, "")) === runningTotal;
    if (
      unlabelledTotal ||
      (labelled &&
        filled.every(
          (cell) => isTotalLabel(cell.text) || isNumeric(cell.text) || isMoney(cell.text),
        ))
    ) {
      log("total");
      const expected = writtenTotal();
      if (expected !== null) {
        const isSection = expected === sectionTotal && expected !== runningTotal;
        controlTotals.push({
          label: filled.find((cell) => isTotalLabel(cell.text))?.text.replace(/:$/, "") ?? "Total",
          row,
          expected,
          matchedAtImport: expected === runningTotal || expected === sectionTotal,
          itemIds: isSection ? items.slice(sectionStart).map((item) => item.id) : null,
        });
      }
      sectionStart = items.length;
      sectionTotal = 0;
      continue;
    }

    // --- Values shared by every item on the row.
    const read = (field: FieldKey): string => {
      const column = fieldColumns.get(field);
      const value = valueAt(column);
      if (value !== "" && !isBlankWord(value)) {
        lastFilled.set(field, value);
        return value;
      }
      if (column !== undefined && value === "" && config.fillDown.includes(field))
        return lastFilled.get(field) ?? "";
      return "";
    };
    const joinedName = collapseSpaces(`${read("firstName")} ${read("lastName")}`);
    const name = collapseSpaces(read("name")) || joinedName;
    const raw: Record<string, string> = {};
    for (const [field, column] of fieldColumns) {
      const value = rawAt(column);
      if (value !== "") raw[field] = value;
    }
    const custom: Record<string, string> = {};
    for (const { column, label } of customColumns) {
      const value = rawAt(column);
      if (value !== "") custom[label] = value;
    }
    const base: OrderItem = {
      ...emptyItem(""),
      sourceRow: row,
      raw,
      custom,
      name,
      orderRef: collapseSpaces(read("orderRef")),
      email: collapseSpaces(read("email")),
      phone: collapseSpaces(read("phone")),
      household: collapseSpaces(read("household")),
      team:
        collapseSpaces(read("team")) ||
        (fieldColumns.has("team") ? "" : (config.defaults.team ?? "")),
      group: collapseSpaces(read("group")),
      department: collapseSpaces(read("department")),
      pickup: collapseSpaces(read("pickup")),
      shipping: read("shipping"),
      paid: collapseSpaces(read("paid")),
      product:
        collapseSpaces(read("product")) ||
        (fieldColumns.has("product") ? "" : collapseSpaces(config.defaults.product ?? "")),
      brand: collapseSpaces(read("brand")),
      style: collapseSpaces(read("style")),
      sku: collapseSpaces(read("sku")),
      color:
        normalizeColor(read("color")) ||
        (fieldColumns.has("color") ? "" : normalizeColor(config.defaults.color ?? "")),
      printedName: collapseSpaces(read("printedName")),
      number: collapseSpaces(read("number")).replace(/^#\s*/, ""),
      notes: read("notes"),
    };

    const decorationsFor = (designOverride?: string): Decoration[] => {
      const list: Decoration[] = [];
      const defaultsApply = (field: "design" | "method" | "location") =>
        fieldColumns.has(field) ? "" : collapseSpaces(config.defaults[field] ?? "");
      list.push(
        ...splitDecorations(
          designOverride ?? (read("design") || defaultsApply("design")),
          read("method") || defaultsApply("method"),
          read("location") || defaultsApply("location"),
        ),
      );
      for (const slot of ["2", "3"] as const) {
        list.push(
          ...splitDecorations(
            read(`design${slot}`),
            read(`method${slot}`),
            read(`location${slot}`),
          ),
        );
      }
      return list;
    };

    const before = items.length;
    const push = (item: OrderItem, column: number | null) => {
      if (items.length >= IMPORT_LIMITS.maxItems) {
        throw new ImportError(
          "too-many-items",
          `This order has more than ${IMPORT_LIMITS.maxItems.toLocaleString("en-US")} garment lines. Split it into smaller orders.`,
        );
      }
      item.id = column === null ? `r${row}` : `r${row}c${column + 1}`;
      item.sourceColumn = column === null ? null : headers[column] || columnLetter(column);
      items.push(item);
      runningTotal += item.quantity ?? 0;
      sectionTotal += item.quantity ?? 0;
    };

    if (config.layout === "matrix") {
      for (const { column, size } of sizeColumns) {
        const written = rawAt(column);
        if (cells[column]?.problem !== undefined) {
          push(
            {
              ...base,
              raw: { ...raw, size: headers[column] ?? size, quantity: written },
              size,
              quantity: null,
              decorations: decorationsFor(),
            },
            column,
          );
          continue;
        }
        if (isBlankWord(written)) continue;
        const parsed = parseQuantity(written);
        if (parsed.value === 0) continue;
        push(
          {
            ...base,
            raw: { ...raw, size: headers[column] || size, quantity: written },
            size,
            quantity: parsed.value,
            decorations: decorationsFor(),
          },
          column,
        );
      }
    } else if (usesProductColumns) {
      for (const group of productGroups) {
        const { columns } = group;
        const sizeText = valueAt(columns.size);
        const quantityText = valueAt(columns.quantity);
        const noSize = isBlankWord(sizeText);
        const parsed =
          columns.quantity !== undefined
            ? parseQuantity(isBlankWord(quantityText) ? "" : quantityText)
            : fieldColumns.has("quantity")
              ? parseQuantity(valueAt(fieldColumns.get("quantity")))
              : { value: 1 };
        const cellFailed = Object.values(columns).some((column) => cells[column]?.problem);
        const nothingOrdered =
          columns.size !== undefined
            ? noSize &&
              (columns.quantity === undefined || isBlankWord(quantityText) || parsed.value === 0)
            : isBlankWord(quantityText) || parsed.value === 0;
        // A blank size on a roster is a player who still needs a jersey, not a skipped product.
        if (nothingOrdered && !cellFailed && config.layout !== "roster") continue;
        const color = valueAt(columns.color);
        const design = valueAt(columns.design);
        const wearsName = personalized === null || personalized.includes(looseKey(group.product));
        push(
          {
            ...base,
            raw: {
              ...raw,
              product: group.product,
              ...(columns.size !== undefined && { size: rawAt(columns.size) }),
              ...(columns.quantity !== undefined && { quantity: quantityText }),
              ...(color && { color }),
              ...(design && { design }),
            },
            product: collapseSpaces(group.product),
            size:
              columns.size === undefined ? "One Size" : noSize ? "" : normalizeSize(sizeText).size,
            color: isBlankWord(color) ? base.color : normalizeColor(color),
            quantity: parsed.value,
            decorations: decorationsFor(isBlankWord(design) ? undefined : design),
            printedName: wearsName ? base.printedName : "",
            number: wearsName ? base.number : "",
          },
          columns.size ?? columns.quantity ?? group.firstColumn,
        );
      }
    } else {
      const sizeText = read("size");
      push(
        {
          ...base,
          size: normalizeSize(sizeText).size,
          quantity: fieldColumns.has("quantity")
            ? parseQuantity(valueAt(fieldColumns.get("quantity"))).value
            : 1,
          decorations: decorationsFor(),
        },
        null,
      );
    }

    const created = items.slice(before);
    log(created.length > 0 ? "imported" : "no-items", created.length);
    if (created.length === 0) emptyPeople.push({ row, name: name || text.slice(0, 60) });

    const totalColumn = fieldColumns.get("rowTotal");
    if (totalColumn !== undefined && isNumeric(rawAt(totalColumn))) {
      const expected = Number(rawAt(totalColumn).replace(/,/g, ""));
      const actual = created.reduce((sum, item) => sum + (item.quantity ?? 0), 0);
      if (expected !== actual) {
        controlTotals.push({
          label: headers[totalColumn] || "Row total",
          row,
          expected,
          matchedAtImport: false,
          itemIds: created.map((item) => item.id),
        });
      }
    }
  }

  unifySpelling(items);

  const add = (
    code: Issue["code"],
    level: Issue["level"],
    title: string,
    detail: string,
    rows: number[],
  ) => {
    if (rows.length === 0) return;
    importIssues.push({
      id: `${code}:${hashText(rows.join(","))}`,
      code,
      level,
      title,
      detail,
      itemIds: items
        .filter((item) => item.sourceRow !== null && rows.includes(item.sourceRow))
        .slice(0, 500)
        .map((item) => item.id),
      rows,
      fixes: [],
    });
  };
  const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);
  add(
    "error-value", "warning",
    `${errorRows.size} ${plural(errorRows.size, "row has", "rows have")} a spreadsheet error such as #REF!`,
    "Those cells were read as blank. Fill in the right value below, or fix the spreadsheet and import it again.",
    [...errorRows],
  ); // prettier-ignore
  add(
    "formula-no-value", "warning",
    `${formulaNoValue.size} ${plural(formulaNoValue.size, "row has", "rows have")} a formula with no saved result`,
    "OrderFold never runs formulas, so those cells were read as blank. Open the file in Excel, save it and import it again, or type the values below.",
    [...formulaNoValue],
  ); // prettier-ignore
  add(
    "formula-cells", "info",
    "Some cells are formulas",
    "The last value saved in the spreadsheet was used. Formulas are never run.",
    [...formulaRows].filter((row) => !formulaNoValue.has(row)),
  ); // prettier-ignore
  add(
    "merged-cells", "warning",
    `${mergedRows.size} ${plural(mergedRows.size, "row shares", "rows share")} a merged quantity cell`,
    "A merged cell holds one number for several rows or columns, so only the first one was counted. Type the quantity for the others, or leave them out.",
    [...mergedRows],
  ); // prettier-ignore
  add(
    "rows-above-header", "warning",
    `${skippedAbove.length} filled ${plural(skippedAbove.length, "row was", "rows were")} skipped above the headings`,
    `The column headings were taken from row ${config.headerRow + 1}. If garments are listed above it, import the file again and choose an earlier heading row.`,
    skippedAbove,
  ); // prettier-ignore
  add(
    "row-without-items", "warning",
    `${emptyPeople.length} ${plural(emptyPeople.length, "row has", "rows have")} no garments`,
    `Nothing was ordered on ${plural(emptyPeople.length, "this row", "these rows")}: ${emptyPeople.slice(0, 5).map((person) => person.name).join(", ")}${emptyPeople.length > 5 ? " and others" : ""}. Check that nothing was missed.`,
    emptyPeople.map((person) => person.row),
  ); // prettier-ignore
  add(
    "blank-rows", "info",
    `${blankRows.length} blank ${plural(blankRows.length, "row", "rows")} in the middle of the data`,
    "Blank rows were skipped. Everything after them was still imported.",
    blankRows,
  ); // prettier-ignore

  return { items, ledger, controlTotals, importIssues };
}

/** Uses the most common spelling where only case, spacing or punctuation differs. */
export function unifySpelling(items: OrderItem[]): void {
  const unify = (
    key: (value: string) => string,
    get: (item: OrderItem) => string[],
    set: (item: OrderItem, map: (value: string) => string) => void,
  ) => {
    const spellings = new Map<string, Map<string, number>>();
    for (const item of items) {
      for (const value of get(item)) {
        if (value === "") continue;
        const counts = spellings.get(key(value)) ?? new Map<string, number>();
        counts.set(value, (counts.get(value) ?? 0) + 1);
        spellings.set(key(value), counts);
      }
    }
    const best = new Map<string, string>();
    for (const [id, counts] of spellings) {
      // Map order is first-seen order, so ties keep the first spelling.
      best.set(id, [...counts].reduce((top, entry) => (entry[1] > top[1] ? entry : top))[0]);
    }
    for (const item of items)
      set(item, (value) => (value === "" ? "" : (best.get(key(value)) ?? value)));
  };
  // Symbols-only values would all share an empty loose key, so they fall back to the exact text.
  const loose = (value: string) => looseKey(value) || value;
  unify(
    loose,
    (item) => [item.product],
    (item, map) => (item.product = map(item.product)),
  );
  unify(
    loose,
    (item) => [item.brand],
    (item, map) => (item.brand = map(item.brand)),
  );
  unify(
    nameKey,
    (item) => [item.color],
    (item, map) => (item.color = map(item.color)),
  );
  for (const field of ["style", "team", "group", "department", "pickup", "household"] as const) {
    unify(
      nameKey,
      (item) => [item[field]],
      (item, map) => (item[field] = map(item[field])),
    );
  }
  for (const field of ["design", "method", "location"] as const) {
    unify(
      nameKey,
      (item) => item.decorations.map((decoration) => decoration[field]),
      (item, map) =>
        (item.decorations = item.decorations.map((decoration) => ({
          ...decoration,
          [field]: map(decoration[field]),
        }))),
    );
  }
}
