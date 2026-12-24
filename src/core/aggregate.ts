import type { GroupBy, Order, OrderItem } from "./types";
import { compareSizes } from "./normalize/sizes";
import { compareText } from "./normalize/text";
import { groupPeople, type Recipient } from "./people";
import { validateOrder } from "./validate/validate";

export const quantityOf = (item: OrderItem): number => item.quantity ?? 0;

/** The only items any document may count: included, with at least one garment. */
export const acceptedItems = (order: Pick<Order, "items">): OrderItem[] =>
  order.items.filter((item) => !item.excluded && quantityOf(item) > 0);

export const sumQuantity = (items: OrderItem[]): number =>
  items.reduce((sum, item) => sum + quantityOf(item), 0);

export function groupItems<T>(items: T[], keyOf: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const list = groups.get(key);
    if (list) list.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

export const sortedSizes = (sizes: Iterable<string>): string[] =>
  [...new Set(sizes)].sort(compareSizes);

// ---------------------------------------------------------------- Purchasing

export interface PurchasingLine {
  brand: string;
  style: string;
  product: string;
  color: string;
  size: string;
  quantity: number;
}

export interface PurchasingGarment {
  brand: string;
  style: string;
  product: string;
  sizes: string[];
  colors: { color: string; bySize: Record<string, number>; total: number }[];
  bySize: Record<string, number>;
  total: number;
}

export interface Purchasing {
  garments: PurchasingGarment[];
  lines: PurchasingLine[];
  total: number;
}

const KEY = "\u0001";

export function buildPurchasing(order: Pick<Order, "items">): Purchasing {
  const garments: PurchasingGarment[] = [];
  const lines: PurchasingLine[] = [];
  const groups = groupItems(acceptedItems(order), (item) =>
    [item.brand, item.style, item.product].join(KEY),
  );
  for (const items of groups.values()) {
    const { brand, style, product } = items[0]!;
    const sizes = sortedSizes(items.map((item) => item.size));
    const bySize: Record<string, number> = {};
    const colors = [...groupItems(items, (item) => item.color)]
      .sort(([a], [b]) => compareText(a, b))
      .map(([color, list]) => {
        const row: Record<string, number> = {};
        for (const item of list) {
          row[item.size] = (row[item.size] ?? 0) + quantityOf(item);
          bySize[item.size] = (bySize[item.size] ?? 0) + quantityOf(item);
        }
        return { color, bySize: row, total: sumQuantity(list) };
      });
    garments.push({ brand, style, product, sizes, colors, bySize, total: sumQuantity(items) });
  }
  garments.sort(
    (a, b) =>
      compareText(a.product, b.product) ||
      compareText(a.brand, b.brand) ||
      compareText(a.style, b.style),
  );
  for (const garment of garments) {
    for (const color of garment.colors) {
      for (const size of garment.sizes) {
        const quantity = color.bySize[size];
        if (quantity) {
          lines.push({
            brand: garment.brand,
            style: garment.style,
            product: garment.product,
            color: color.color,
            size,
            quantity,
          });
        }
      }
    }
  }
  return { garments, lines, total: lines.reduce((sum, line) => sum + line.quantity, 0) };
}

// ---------------------------------------------------------------- Production

export interface ProductionRow {
  product: string;
  brand: string;
  style: string;
  color: string;
  bySize: Record<string, number>;
  total: number;
}

/** One press or machine setup: a design, applied one way, in one place. */
export interface ProductionJob {
  key: string;
  jobNumber: number;
  design: string;
  method: string;
  location: string;
  sizes: string[];
  rows: ProductionRow[];
  /** Garments that pass through this job. */
  pieces: number;
  personalized: number;
  notes: { text: string; who: string; quantity: number }[];
}

export interface Production {
  jobs: ProductionJob[];
  /** Physical garments, each counted once. */
  garments: number;
  /** Times a decoration is applied. A garment with two prints counts twice. */
  operations: number;
  multiPrintGarments: number;
  undecorated: number;
}

export function buildProduction(order: Pick<Order, "items">): Production {
  const items = acceptedItems(order);
  const jobs = new Map<
    string,
    { design: string; method: string; location: string; entries: OrderItem[] }
  >();
  let operations = 0;
  let undecorated = 0;
  let multiPrintGarments = 0;
  const add = (design: string, method: string, location: string, item: OrderItem) => {
    const key = [design, method, location].join(KEY);
    const job = jobs.get(key) ?? { design, method, location, entries: [] };
    job.entries.push(item);
    jobs.set(key, job);
  };
  for (const item of items) {
    if (item.decorations.length === 0) {
      undecorated += quantityOf(item);
      add("", "", "", item);
      continue;
    }
    if (item.decorations.length > 1) multiPrintGarments += quantityOf(item);
    for (const part of item.decorations) {
      operations += quantityOf(item);
      add(part.design, part.method, part.location, item);
    }
  }
  const result = [...jobs.entries()]
    .sort(([, a], [, b]) => {
      const blank = (job: typeof a) => Number(!job.design && !job.method && !job.location);
      return (
        blank(a) - blank(b) ||
        compareText(a.design, b.design) ||
        compareText(a.method, b.method) ||
        compareText(a.location, b.location)
      );
    })
    .map(([key, job], index): ProductionJob => {
      const rows = [
        ...groupItems(job.entries, (item) =>
          [item.product, item.brand, item.style, item.color].join(KEY),
        ).values(),
      ]
        .map((list): ProductionRow => {
          const bySize: Record<string, number> = {};
          for (const item of list) bySize[item.size] = (bySize[item.size] ?? 0) + quantityOf(item);
          const { product, brand, style, color } = list[0]!;
          return { product, brand, style, color, bySize, total: sumQuantity(list) };
        })
        .sort(
          (a, b) =>
            compareText(a.product, b.product) ||
            compareText(a.style, b.style) ||
            compareText(a.color, b.color),
        );
      return {
        key,
        jobNumber: index + 1,
        design: job.design,
        method: job.method,
        location: job.location,
        sizes: sortedSizes(job.entries.map((item) => item.size)),
        rows,
        pieces: sumQuantity(job.entries),
        personalized: sumQuantity(job.entries.filter((item) => item.printedName || item.number)),
        notes: job.entries
          .filter((item) => item.notes)
          .map((item) => ({
            text: item.notes,
            who: [item.name, [item.color, item.product, item.size].filter(Boolean).join(" ")]
              .filter(Boolean)
              .join(", "),
            quantity: quantityOf(item),
          })),
      };
    });
  return {
    jobs: result,
    garments: sumQuantity(items),
    operations,
    multiPrintGarments,
    undecorated,
  };
}

// ---------------------------------------------------------------- Packing

export interface PackingSlip {
  id: string;
  /** 1-based position in the packing order, also used on the bag label. */
  sequence: number;
  recipient: string;
  named: boolean;
  groupLabel: string;
  orderRefs: string[];
  items: OrderItem[];
  pieces: number;
  pickup: string[];
  shipping: string[];
  /** Opaque reference for QR codes. Contains no customer details. */
  code: string;
}

const distinct = (values: string[]) => [...new Set(values.filter(Boolean))];

function slipCode(orderId: string, slipId: string): string {
  let hash = 0xcbf29ce484222325n;
  for (const char of new TextEncoder().encode(`${orderId}/${slipId}`)) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(char)) * 0x100000001b3n);
  }
  const text = hash.toString(32).toUpperCase().padStart(13, "0");
  return `OF-${text.slice(0, 4)}-${text.slice(4, 8)}`;
}

const GROUP_FIELDS: Record<Exclude<GroupBy, "none">, keyof OrderItem> = {
  household: "household",
  team: "team",
  department: "department",
  group: "group",
  pickup: "pickup",
};

export function buildPacking(order: Pick<Order, "id" | "items" | "settings">): PackingSlip[] {
  const accepted = new Set(acceptedItems(order).map((item) => item.id));
  const { packingGroupBy: groupBy } = order.settings;
  const people: Recipient[] = groupPeople(order)
    .recipients.map((person) => ({
      ...person,
      items: person.items.filter((item) => accepted.has(item.id)),
    }))
    .filter((person) => person.items.length > 0);

  let slips: {
    id: string;
    recipient: string;
    named: boolean;
    groupLabel: string;
    items: OrderItem[];
  }[];
  if (groupBy === "none") {
    slips = people.map((person) => ({
      id: person.id,
      recipient: person.name,
      named: person.named,
      groupLabel: distinct(
        person.items.map((item) => item.team || item.department || item.group),
      ).join(", "),
      items: person.items,
    }));
  } else {
    const field = GROUP_FIELDS[groupBy];
    // Items are grouped, not people, so someone on two teams gets the right pieces in each bag.
    const everything = people.flatMap((person) => person.items);
    slips = [...groupItems(everything, (item) => String(item[field]))].flatMap(([label, items]) =>
      label === ""
        ? // No group to pack with, so these people keep their own slips.
          people.flatMap((person) => {
            const own = person.items.filter((item) => item[field] === "");
            return own.length === 0
              ? []
              : [
                  {
                    id: person.id,
                    recipient: person.name,
                    named: person.named,
                    groupLabel: "",
                    items: own,
                  },
                ];
          })
        : [
            {
              id: `${groupBy}:${label.toLowerCase()}`,
              recipient: label,
              named: true,
              groupLabel: `Packed by ${groupBy === "group" ? "group" : groupBy}`,
              items,
            },
          ],
    );
  }
  return slips
    .sort(
      (a, b) =>
        Number(!a.named) - Number(!b.named) ||
        compareText(a.recipient, b.recipient) ||
        compareText(a.groupLabel, b.groupLabel) ||
        compareText(a.id, b.id),
    )
    .map((slip, index) => ({
      ...slip,
      items: [...slip.items].sort(
        (a, b) =>
          (groupBy === "none" ? 0 : compareText(a.name, b.name)) ||
          compareText(a.product, b.product) ||
          compareText(a.color, b.color) ||
          compareSizes(a.size, b.size),
      ),
      sequence: index + 1,
      orderRefs: distinct(slip.items.map((item) => item.orderRef)),
      pieces: sumQuantity(slip.items),
      pickup: distinct(slip.items.map((item) => item.pickup)),
      shipping: distinct(slip.items.map((item) => item.shipping)),
      code: slipCode(order.id, slip.id),
    }));
}

// ---------------------------------------------------------------- Personalization

export interface PersonalizationGroup {
  product: string;
  color: string;
  design: string;
  items: OrderItem[];
  pieces: number;
}

export function buildPersonalization(order: Pick<Order, "items">): PersonalizationGroup[] {
  const items = acceptedItems(order).filter((item) => item.printedName || item.number);
  const designOf = (item: OrderItem) =>
    distinct(item.decorations.map((part) => part.design)).join(" + ");
  return [
    ...groupItems(items, (item) => [item.product, item.color, designOf(item)].join(KEY)).values(),
  ]
    .map((list) => ({
      product: list[0]!.product,
      color: list[0]!.color,
      design: designOf(list[0]!),
      items: [...list].sort(
        (a, b) =>
          compareText(a.team, b.team) ||
          compareSizes(a.size, b.size) ||
          compareText(a.number, b.number) ||
          compareText(a.printedName, b.printedName),
      ),
      pieces: sumQuantity(list),
    }))
    .sort(
      (a, b) =>
        compareText(a.product, b.product) ||
        compareText(a.color, b.color) ||
        compareText(a.design, b.design),
    );
}

// ---------------------------------------------------------------- Summary

export interface OrderSummary {
  garments: number;
  lines: number;
  recipients: number;
  products: { name: string; quantity: number }[];
  colors: { name: string; quantity: number }[];
  sizes: { name: string; quantity: number }[];
  designs: { name: string; quantity: number }[];
  excludedLines: number;
  excludedGarments: number;
  errors: number;
  warnings: number;
}

export function buildSummary(order: Order): OrderSummary {
  const items = acceptedItems(order);
  const tally = (read: (item: OrderItem) => string[]) => {
    const counts = new Map<string, number>();
    for (const item of items) {
      for (const name of new Set(read(item)))
        if (name) counts.set(name, (counts.get(name) ?? 0) + quantityOf(item));
    }
    return [...counts].map(([name, quantity]) => ({ name, quantity }));
  };
  const issues = validateOrder(order);
  const excluded = order.items.filter((item) => item.excluded);
  const byCount = (list: { name: string; quantity: number }[]) =>
    list.sort((a, b) => b.quantity - a.quantity || compareText(a.name, b.name));
  return {
    garments: sumQuantity(items),
    lines: items.length,
    recipients: buildPacking({
      ...order,
      settings: { ...order.settings, packingGroupBy: "none" },
    }).filter((slip) => slip.named).length,
    products: byCount(tally((item) => [item.product])),
    colors: byCount(tally((item) => [item.color])),
    sizes: tally((item) => [item.size]).sort((a, b) => compareSizes(a.name, b.name)),
    designs: byCount(tally((item) => item.decorations.map((part) => part.design))),
    excludedLines: excluded.length,
    excludedGarments: sumQuantity(excluded),
    errors: issues.filter((issue) => issue.level === "error").length,
    warnings: issues.filter(
      (issue) => issue.level === "warning" && !(issue.id in order.acknowledged),
    ).length,
  };
}
