import type {
  EditableField,
  FixAction,
  Issue,
  IssueCode,
  IssueLevel,
  MergeField,
  Order,
  OrderItem,
} from "../types";
import { normalizeSize } from "../normalize/sizes";
import { parseQuantity } from "../normalize/quantity";
import { similarColors } from "../normalize/colors";
import { compareText, editDistance, hashText, looseKey, nameKey } from "../normalize/text";
import { groupPeople } from "../people";

/** Appends in place. Copying the list each time is quadratic on 10,000-row orders. */
function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);
const count = (value: number, one: string, many: string) =>
  `${value.toLocaleString("en-US")} ${plural(value, one, many)}`;

export function describeItem(item: OrderItem): string {
  return [item.color, item.product || "garment", item.size].filter(Boolean).join(" ");
}

const decorationKey = (item: OrderItem) =>
  item.decorations
    .map((part) => `${part.design}|${part.method}|${part.location}`.toLowerCase())
    .sort()
    .join("+");

const garmentKey = (item: OrderItem) =>
  [item.product, item.brand, item.style, item.sku, item.color, item.size].join("|").toLowerCase();

const personKey = (item: OrderItem) =>
  [
    nameKey(item.name),
    item.email.toLowerCase(),
    item.phone,
    item.orderRef.toLowerCase(),
    nameKey(item.team),
  ].join("|");

export function usesField(order: Order, field: "name" | "color" | "design"): boolean {
  if (field === "design")
    return order.items.some((item) => item.decorations.some((part) => part.design));
  return order.items.some((item) => item[field] !== "");
}

const TOTAL_WORD = /\btotals?\b/i;

/** Imported rows that say "total" somewhere, or whose size grid equals the sum of the rows above. */
function possibleTotals(order: Order, active: OrderItem[]): OrderItem[][] {
  const rows = new Map<number, OrderItem[]>();
  for (const item of active) {
    if (item.sourceRow === null) continue;
    const list = rows.get(item.sourceRow);
    if (list) list.push(item);
    else rows.set(item.sourceRow, [item]);
  }
  const found: OrderItem[][] = [];
  const above = new Map<string, number>();
  let rowsAbove = 0;
  for (const items of rows.values()) {
    const { name, product, color, team, group, department, household } = items[0]!;
    const labelled = [name, product, color, team, group, department, household].some((value) =>
      TOTAL_WORD.test(value),
    );
    const sums =
      order.layout === "matrix" &&
      rowsAbove >= 2 &&
      items.length >= 2 &&
      items.length === above.size &&
      items.every((item) => item.quantity !== null && above.get(item.size) === item.quantity);
    if (labelled || sums) {
      found.push(items);
      continue;
    }
    rowsAbove += 1;
    for (const item of items)
      above.set(item.size, (above.get(item.size) ?? 0) + (item.quantity ?? 0));
  }
  return found;
}

/** Pure function of the order. Every problem is re-derived, so fixing the data clears it. */
export function validateOrder(order: Order): Issue[] {
  const issues: Issue[] = [...order.importIssues];
  const active = order.items.filter((item) => !item.excluded);

  const add = (
    code: IssueCode,
    level: IssueLevel,
    items: OrderItem[],
    title: string,
    detail: string,
    options: { field?: EditableField; fixes?: FixAction[]; salt?: string } = {},
  ) => {
    issues.push({
      id: `${code}:${hashText(items.map((item) => item.id).join(",") + (options.salt ?? ""))}`,
      code,
      level,
      title,
      detail,
      itemIds: items.map((item) => item.id),
      rows: [
        ...new Set(items.flatMap((item) => (item.sourceRow === null ? [] : [item.sourceRow]))),
      ],
      field: options.field,
      fixes: options.fixes ?? [],
    });
  };
  const exclude = (
    items: OrderItem[],
    reason: string,
    label = "Leave out of this order",
  ): FixAction => ({
    type: "exclude",
    label,
    itemIds: items.map((item) => item.id),
    reason,
  });

  if (active.length === 0) {
    add(
      "no-items",
      "error",
      [],
      "This order has no garments",
      "Add a garment, or import the spreadsheet again.",
    );
    return issues;
  }

  // --- Quantities. Grouped by what the spreadsheet said, so one fix can cover many rows.
  const byQuantity = new Map<string, OrderItem[]>();
  const zero: OrderItem[] = [];
  for (const item of active) {
    if (item.quantity === null || !Number.isInteger(item.quantity) || item.quantity < 0) {
      const text = item.raw.quantity ?? "";
      push(byQuantity, text, item);
    } else if (item.quantity === 0) zero.push(item);
  }
  for (const [text, items] of byQuantity) {
    const parsed = parseQuantity(text);
    const base = { field: "quantity" as const, salt: text };
    if (parsed.problem === "negative") {
      add(
        "negative-quantity",
        "error",
        items,
        `Quantity “${text}” is negative`,
        "Type the number of garments to make, or leave the row out if it is a return or cancellation.",
        { ...base, fixes: [exclude(items, `Negative quantity (${text})`)] },
      );
    } else if (parsed.problem === "decimal") {
      add(
        "decimal-quantity",
        "error",
        items,
        `Quantity “${text}” isn't a whole number`,
        "Garments can only be counted in whole numbers.",
        base,
      );
    } else if (parsed.problem === "large") {
      add(
        "large-quantity",
        "error",
        items,
        `Quantity “${text}” is too large`,
        "Check for extra digits. A single line can hold up to 100,000 garments.",
        base,
      );
    } else if (parsed.problem === "invalid") {
      const fixes: FixAction[] =
        parsed.suggestion !== undefined
          ? [
              {
                type: "set",
                label: `Use ${parsed.suggestion}`,
                field: "quantity",
                value: String(parsed.suggestion),
                itemIds: items.map((item) => item.id),
              },
            ]
          : [];
      add(
        "invalid-quantity",
        "error",
        items,
        `“${text}” isn't a quantity`,
        "Type the number of garments to make.",
        { ...base, fixes },
      );
    } else {
      add(
        "missing-quantity",
        "error",
        items,
        `${count(items.length, "line has", "lines have")} no quantity`,
        "Type the number of garments to make.",
        {
          ...base,
          fixes: [
            {
              type: "set",
              label: "Set to 1",
              field: "quantity",
              value: "1",
              itemIds: items.map((item) => item.id),
            },
            exclude(items, "No quantity"),
          ],
        },
      );
    }
  }
  if (zero.length > 0) {
    add(
      "zero-quantity",
      "warning",
      zero,
      `${count(zero.length, "line has", "lines have")} a quantity of 0`,
      "These lines won't appear on production documents.",
      {
        field: "quantity",
        fixes: [exclude(zero, "Quantity is 0")],
      },
    );
  }

  // --- Rows that may repeat the garments above them.
  for (const items of possibleTotals(order, active)) {
    const [first] = items;
    const quantity = items.reduce((sum, item) => sum + (item.quantity ?? 0), 0);
    add(
      "possible-total",
      "warning",
      items,
      `Row ${first!.sourceRow} may be a total, not garments`,
      `It adds ${count(quantity, "garment", "garments")} to the order. Leave it out if it only sums up other rows.`,
      { salt: String(quantity), fixes: [exclude(items, "Total row")] },
    );
  }

  // --- Product and size.
  const noProduct = active.filter((item) => item.product === "");
  if (noProduct.length > 0) {
    add(
      "missing-product",
      "error",
      noProduct,
      `${count(noProduct.length, "line has", "lines have")} no product`,
      "OrderFold can't tell which garment to buy.",
      {
        field: "product",
        fixes: [exclude(noProduct, "No product")],
      },
    );
  }
  const noSize = active.filter((item) => item.size === "");
  if (noSize.length > 0) {
    add(
      "missing-size",
      "error",
      noSize,
      `${count(noSize.length, "line has", "lines have")} no size`,
      "Ask the customer, then type the size. Use One Size for hats and bags.",
      { field: "size" },
    );
  }
  const oddSizes = new Map<string, OrderItem[]>();
  for (const item of active) {
    if (item.size === "") continue;
    if (normalizeSize(item.size, order.settings.customSizes).system === "unknown") {
      push(oddSizes, item.size, item);
    }
  }
  for (const [size, items] of oddSizes) {
    const { suggestion } = normalizeSize(size, order.settings.customSizes);
    const fixes: FixAction[] = [];
    if (suggestion) {
      fixes.push({
        type: "set",
        label: `Use ${suggestion}`,
        field: "size",
        value: suggestion,
        itemIds: items.map((item) => item.id),
      });
    }
    fixes.push({ type: "add-custom-size", label: `Keep “${size}” as a size`, size });
    add(
      "unknown-size",
      "error",
      items,
      `“${size}” isn't a size OrderFold knows`,
      suggestion
        ? `It may mean ${suggestion}. Confirm it, or type the right size.`
        : "Type the right size, or keep it if this garment really comes in it.",
      { field: "size", fixes, salt: size },
    );
  }

  // --- Fields that matter only when the order uses them.
  if (usesField(order, "name")) {
    const items = active.filter((item) => item.name === "");
    if (items.length > 0) {
      add(
        "missing-name",
        "warning",
        items,
        `${count(items.length, "garment line has", "garment lines have")} no customer name`,
        "They will be printed together on one slip marked “No name given”.",
        { field: "name" },
      );
    }
  }
  if (usesField(order, "color")) {
    const items = active.filter((item) => item.color === "");
    // Hats and roster jerseys often have no color column at all, so whole products are left alone.
    const needed = items.filter((item) =>
      active.some((other) => other.product === item.product && other.color !== ""),
    );
    if (needed.length > 0) {
      add(
        "missing-color",
        "error",
        needed,
        `${count(needed.length, "line has", "lines have")} no color`,
        "Other lines for the same product have a color.",
        { field: "color" },
      );
    }
  }
  if (usesField(order, "design")) {
    const items = active.filter((item) => !item.decorations.some((part) => part.design));
    if (items.length > 0) {
      add(
        "missing-design",
        "warning",
        items,
        `${count(items.length, "line has", "lines have")} no design`,
        "They will be listed as blank garments on the production sheet.",
        { field: "design" },
      );
    }
  }

  // --- Personalization.
  const byProduct = new Map<string, OrderItem[]>();
  for (const item of active) push(byProduct, item.product, item);
  for (const [product, items] of byProduct) {
    const rule = order.settings.personalization[product];
    for (const field of ["printedName", "number"] as const) {
      const label = field === "number" ? "number" : "printed name";
      const missing = items.filter((item) => item[field] === "");
      if (missing.length === 0) continue;
      const required = rule === "both" || rule === (field === "number" ? "number" : "name");
      const usual = rule === undefined && missing.length < items.length / 2;
      if (required || usual) {
        add(
          "missing-personalization",
          required ? "error" : "warning",
          missing,
          `${count(missing.length, `${product || "garment"} line has`, `${product || "garment"} lines have`)} no ${label}`,
          required
            ? `You marked ${product} as needing a ${label}.`
            : `Most ${product || "garment"} lines have one, so this may have been missed.`,
          { field, salt: field + product },
        );
      }
    }
  }
  const numbers = new Map<string, OrderItem[]>();
  for (const item of active) {
    if (item.number === "") continue;
    const key = [nameKey(item.team), item.product.toLowerCase(), item.number].join("|");
    push(numbers, key, item);
  }
  for (const [key, items] of numbers) {
    const people = new Set(
      items.map((item) => nameKey(item.name) || nameKey(item.printedName) || item.id),
    );
    if (people.size < 2) continue;
    const sample = items[0]!;
    add(
      "duplicate-number",
      "warning",
      items,
      `Number ${sample.number} is used by ${people.size} people${sample.team ? ` on ${sample.team}` : ""}`,
      `${items
        .map((item) => item.name || item.printedName || "No name")
        .slice(0, 5)
        .join(", ")} have number ${sample.number} on their ${sample.product || "garment"}.`,
      { field: "number", salt: key },
    );
  }

  // --- Repeated rows.
  const repeats = new Map<string, OrderItem[]>();
  for (const item of active) {
    // Without a name, repeated lines are normal: a grid can list the same garment twice.
    if (item.name === "" && item.orderRef === "" && item.printedName === "") continue;
    const key = [
      personKey(item),
      garmentKey(item),
      decorationKey(item),
      item.printedName,
      item.number,
      item.quantity,
      item.notes,
    ].join("|");
    push(repeats, key, item);
  }
  // A form submitted twice repeats every garment on the row, so those lines share one warning.
  const repeatGroups = new Map<string, OrderItem[][]>();
  for (const items of repeats.values()) {
    if (items.length < 2) continue;
    push(
      repeatGroups,
      `${personKey(items[0]!)}|${items.map((item) => item.sourceRow ?? item.id).join(",")}`,
      items,
    );
  }
  for (const [key, groups] of repeatGroups) {
    const first = groups[0]![0]!;
    const who = first.name || first.printedName || first.orderRef;
    const copies = groups[0]!.length;
    const lines = groups.map(
      (items) => `${items[0]!.quantity ?? "?"} × ${describeItem(items[0]!)}`,
    );
    const extras = groups.flatMap((items) => items.slice(1));
    add(
      "duplicate-row",
      "warning",
      groups.flat(),
      `${who} has the same order ${copies === 2 ? "twice" : `${copies} times`}`,
      `Repeated: ${lines.slice(0, 4).join(", ")}${lines.length > 4 ? " and more" : ""}. Keep them if the customer really ordered more than one.`,
      {
        salt: key,
        fixes: [
          exclude(
            extras,
            "Duplicate line",
            copies === 2 ? "Remove the repeat" : `Remove ${copies - 1} repeats`,
          ),
        ],
      },
    );
  }

  // One garment listed twice because it has two prints would be bought twice.
  const prints = new Map<string, OrderItem[]>();
  for (const item of active) {
    if (item.name === "" || item.decorations.length === 0) continue;
    const key = [
      personKey(item),
      garmentKey(item),
      item.printedName,
      item.number,
      item.quantity,
    ].join("|");
    push(prints, key, item);
  }
  for (const [key, items] of prints) {
    if (items.length < 2 || new Set(items.map(decorationKey)).size !== items.length) continue;
    const locations = items.flatMap((item) =>
      item.decorations.map((part) => part.location.toLowerCase()),
    );
    // Two chest prints can't share a garment, so it only asks when the locations differ.
    if (
      locations.some((location) => location === "") ||
      new Set(locations).size !== locations.length
    )
      continue;
    const first = items[0]!;
    add(
      "possible-multi-print",
      "warning",
      items,
      `${first.name}: ${items.length} garments, or one with ${items.length} prints?`,
      `The lines match except for the print: ${items.map((item) => item.decorations.map((part) => `${part.design} (${part.location})`).join(" + ")).join(", ")}. They count as ${items.length} separate garments now.`,
      {
        salt: key,
        fixes: [
          {
            type: "merge-prints",
            label: "It's one garment",
            itemIds: items.map((item) => item.id),
          },
        ],
      },
    );
  }

  // --- People.
  const people = groupPeople(order);
  if (people.undecided.length > 0) {
    const items = people.undecided.flatMap((entry) => entry.itemIds);
    const lookup = new Map(active.map((item) => [item.id, item]));
    const names = people.undecided.map((entry) => entry.name);
    add(
      "same-name",
      "warning",
      items.map((id) => lookup.get(id)!),
      `${count(names.length, "name appears", "names appear")} on more than one row`,
      `Is each one the same person? ${names.slice(0, 6).join(", ")}${names.length > 6 ? ` and ${names.length - 6} more` : ""}. There is no email, phone or order ID to prove it, so they get separate packing slips until you decide.`,
      {
        field: "name",
        fixes: [
          {
            type: "same-name",
            label: names.length === 1 ? "Same person, combine" : "Same people, combine them",
            names: people.undecided.map((entry) => entry.key),
            rule: "combine",
          },
          {
            type: "same-name",
            label: "Different people, keep separate",
            names: people.undecided.map((entry) => entry.key),
            rule: "separate",
          },
        ],
      },
    );
  }
  for (const entry of people.keptApart) {
    const ids = new Set(entry.itemIds);
    add(
      "separate-people",
      "info",
      active.filter((item) => ids.has(item.id)),
      `${entry.count} different people are called ${entry.name}`,
      "Their email, phone or order ID differs, so each gets a separate packing slip.",
      {
        field: "name",
        fixes: [
          { type: "same-name", label: "Same person, combine", names: [entry.key], rule: "combine" },
        ],
      },
    );
  }
  const byContact = new Map<string, Map<string, OrderItem[]>>();
  for (const item of active) {
    if (!item.email || !item.name) continue;
    const names = byContact.get(item.email.toLowerCase()) ?? new Map<string, OrderItem[]>();
    push(names, nameKey(item.name), item);
    byContact.set(item.email.toLowerCase(), names);
  }
  for (const [email, names] of byContact) {
    const keys = [...names.keys()];
    for (let i = 0; i < keys.length; i += 1) {
      for (let j = i + 1; j < keys.length && j < 20; j += 1) {
        const [a, b] = [keys[i]!, keys[j]!];
        if (looseKey(a) !== looseKey(b) && editDistance(a, b, 2) > 2) continue;
        const [first, second] = [names.get(a)!, names.get(b)!];
        add(
          "similar-people",
          "warning",
          [...first, ...second],
          `“${first[0]!.name}” and “${second[0]!.name}” may be one person`,
          `Both orders use the same email address.`,
          {
            field: "name",
            salt: email,
            fixes: [
              {
                type: "set",
                label: `Use “${first[0]!.name}”`,
                field: "name",
                value: first[0]!.name,
                itemIds: second.map((item) => item.id),
              },
              {
                type: "set",
                label: `Use “${second[0]!.name}”`,
                field: "name",
                value: second[0]!.name,
                itemIds: first.map((item) => item.id),
              },
            ],
          },
        );
      }
    }
  }

  // --- Values that look like two spellings of one thing.
  similarValues(active, "product", (item) => [item.product], add);
  similarValues(active, "color", (item) => [item.color], add);
  similarValues(active, "brand", (item) => [item.brand], add);
  similarValues(active, "design", (item) => item.decorations.map((part) => part.design), add);

  // --- One style number or SKU, several garments.
  for (const field of ["style", "sku"] as const) {
    const seen = new Map<string, OrderItem[]>();
    for (const item of active) {
      if (item[field] === "") continue;
      const key = field === "style" ? `${item.style}|${item.brand}` : item.sku;
      push(seen, key.toLowerCase(), item);
    }
    for (const [key, items] of seen) {
      const products = [...new Set(items.map((item) => item.product))].filter(Boolean);
      if (products.length < 2) continue;
      add(
        "conflicting-garment",
        "warning",
        items,
        `${field === "style" ? "Style" : "SKU"} ${items[0]![field]} is used for ${products.length} products`,
        `${products.slice(0, 4).join(", ")}. They will be listed separately when you buy garments.`,
        { field, salt: key },
      );
    }
  }
  const styleless = new Map<string, OrderItem[]>();
  for (const item of active) if (item.product) push(styleless, item.product, item);
  for (const [product, items] of styleless) {
    const blank = items.filter((item) => item.style === "");
    if (blank.length > 0 && blank.length < items.length) {
      const styles = [...new Set(items.map((item) => item.style).filter(Boolean))];
      add(
        "conflicting-garment",
        "warning",
        blank,
        `${count(blank.length, `${product} line has`, `${product} lines have`)} no style number`,
        `Other ${product} lines use ${styles.slice(0, 3).join(", ")}. Without it they are bought as a separate garment.`,
        {
          field: "style",
          salt: `blank${product}`,
          fixes:
            styles.length === 1
              ? [
                  {
                    type: "set",
                    label: `Use ${styles[0]}`,
                    field: "style",
                    value: styles[0]!,
                    itemIds: blank.map((item) => item.id),
                  },
                ]
              : [],
        },
      );
    }
  }

  // --- A design that shows up once on an unusual garment.
  const designProducts = new Map<string, Map<string, OrderItem[]>>();
  for (const item of active) {
    for (const part of item.decorations) {
      if (!part.design) continue;
      const products = designProducts.get(part.design) ?? new Map<string, OrderItem[]>();
      push(products, item.product, item);
      designProducts.set(part.design, products);
    }
  }
  for (const [design, products] of designProducts) {
    const total = [...products.values()].reduce((sum, items) => sum + items.length, 0);
    for (const [product, items] of products) {
      const productTotal = byProduct.get(product)?.length ?? 0;
      if (total >= 8 && items.length === 1 && productTotal >= 5) {
        add(
          "design-mismatch",
          "info",
          items,
          `“${design}” is on only one ${product || "garment"}`,
          `The other ${total - 1} lines with this design are on different garments. Check that it wasn't a mistake.`,
          { field: "design", salt: design },
        );
      }
    }
  }

  // --- Totals written in the spreadsheet.
  const quantities = new Map(active.map((item) => [item.id, item.quantity ?? 0]));
  const all = [...quantities.values()].reduce((sum, value) => sum + value, 0);
  for (const control of order.controlTotals) {
    if (control.matchedAtImport) continue;
    const actual =
      control.itemIds === null
        ? all
        : control.itemIds.reduce((sum, id) => sum + (quantities.get(id) ?? 0), 0);
    if (actual === control.expected) continue;
    issues.push({
      id: `control-total:${control.row}:${actual}`,
      code: "control-total",
      level: "warning",
      title: `Row ${control.row} says the total is ${control.expected.toLocaleString("en-US")}, but it adds up to ${actual.toLocaleString("en-US")}`,
      detail: "Check the quantities against the spreadsheet. One of them may be out of date.",
      itemIds: control.itemIds ?? [],
      rows: [control.row],
      field: "quantity",
      fixes: [],
    });
  }

  const order_: Record<IssueLevel, number> = { error: 0, warning: 1, info: 2 };
  return issues.sort((a, b) => order_[a.level] - order_[b.level]);
}

type Add = (
  code: IssueCode,
  level: IssueLevel,
  items: OrderItem[],
  title: string,
  detail: string,
  options?: { field?: EditableField; fixes?: FixAction[]; salt?: string },
) => void;

const PRODUCT_WORDS: [RegExp, string][] = [
  [/\b(t[\s-]?shirts?|tees?|tshirts?)\b/g, "tee"],
  [/\b(hoodies?|hooded sweatshirts?|hoody)\b/g, "hoodie"],
  [/\b(long[\s-]?sleeves?|ls|l\/s)\b/g, "longsleeve"],
  [/\b(hats?|caps?)\b/g, "hat"],
  [/\b(crewnecks?|crews?|crew[\s-]necks?)\b/g, "crewneck"],
];
const productMeaning = (value: string) => {
  let text = value.toLowerCase();
  for (const [pattern, word] of PRODUCT_WORDS) text = text.replace(pattern, word);
  return text
    .replace(/s\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
};

/** Letters differ slightly, but digits don't: "Logo 1" and "Logo 2" are two designs. */
function looksLikeTypo(a: string, b: string): boolean {
  const digits = (value: string) => value.replace(/\D/g, "");
  if (digits(a) !== digits(b)) return false;
  const [left, right] = [looseKey(a), looseKey(b)];
  if (left === right) return true;
  const length = Math.min(left.length, right.length);
  if (length < 5) return false;
  // "Logo A" and "Logo B" differ by a whole word, not a typo.
  const wordsA = a.toLowerCase().split(/\s+/);
  const wordsB = b.toLowerCase().split(/\s+/);
  if (
    wordsA.length === wordsB.length &&
    wordsA.some(
      (word, index) => word !== wordsB[index] && Math.min(word.length, wordsB[index]!.length) <= 3,
    )
  )
    return false;
  return editDistance(left, right, 2) <= (length >= 9 ? 2 : 1);
}

function similarValues(
  items: OrderItem[],
  field: MergeField,
  read: (item: OrderItem) => string[],
  add: Add,
) {
  const uses = new Map<string, OrderItem[]>();
  for (const item of items) {
    for (const value of new Set(read(item))) if (value) push(uses, value, item);
  }
  const values = [...uses.keys()].sort(
    (a, b) => uses.get(b)!.length - uses.get(a)!.length || compareText(a, b),
  );
  // Hundreds of distinct values means free text, where pairs of near matches are noise.
  if (values.length > 300) return;
  for (let i = 0; i < values.length; i += 1) {
    for (let j = i + 1; j < values.length; j += 1) {
      const [common, rare] = [values[i]!, values[j]!];
      const alike =
        looksLikeTypo(common, rare) ||
        (field === "color" && similarColors(common, rare)) ||
        (field === "product" && productMeaning(common) === productMeaning(rare));
      if (!alike) continue;
      const affected = uses.get(rare)!;
      const noun = field === "design" ? "designs" : `${field}s`;
      add(
        "similar-value",
        "warning",
        affected,
        `“${common}” and “${rare}” may be the same ${field}`,
        `They are treated as two ${noun} (${count(uses.get(common)!.length, "line", "lines")} and ${count(affected.length, "line", "lines")}). Merge them if they are the same.`,
        {
          field,
          salt: `${field}${common}|${rare}`,
          fixes: [
            {
              type: "merge-values",
              label: `Use “${common}” for both`,
              field,
              from: [rare],
              to: common,
            },
            {
              type: "merge-values",
              label: `Use “${rare}” for both`,
              field,
              from: [common],
              to: rare,
            },
          ],
        },
      );
    }
  }
}

export interface ReviewState {
  issues: Issue[];
  errors: Issue[];
  warnings: Issue[];
  infos: Issue[];
  /** Warnings nobody has accepted yet. */
  openWarnings: Issue[];
}

export function reviewOrder(order: Order): ReviewState {
  const issues = validateOrder(order);
  const pick = (level: IssueLevel) => issues.filter((issue) => issue.level === level);
  const warnings = pick("warning");
  return {
    issues,
    errors: pick("error"),
    warnings,
    infos: pick("info"),
    openWarnings: warnings.filter((issue) => !(issue.id in order.acknowledged)),
  };
}
