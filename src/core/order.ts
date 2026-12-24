import type {
  ChangeEntry,
  Decoration,
  EditableField,
  FixAction,
  ImportConfig,
  MergeField,
  Order,
  OrderItem,
  OrderSettings,
  RawSheet,
} from "./types";
import { buildItems, emptyItem } from "./build/build-order";
import { normalizeColor } from "./normalize/colors";
import { MAX_LINE_QUANTITY } from "./normalize/quantity";
import { normalizeSize } from "./normalize/sizes";
import { collapseSpaces } from "./normalize/text";
import { reconcile } from "./reconcile";
import { reviewOrder } from "./validate/validate";

export function defaultSettings(): OrderSettings {
  return {
    customSizes: [],
    personalization: {},
    sameName: "ask",
    sameNameOverrides: {},
    packingGroupBy: "none",
    productionNotes: {},
    artworkRefs: {},
  };
}

export const today = (now = new Date()): string => {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

export function createOrder(input: {
  sheet: RawSheet;
  config: ImportConfig;
  name: string;
  sourceName: string;
  customer?: string;
  dueDate?: string;
  customSizes?: string[];
  sampleId?: string | null;
  id?: string;
  now?: Date;
}): Order {
  const now = input.now ?? new Date();
  const built = buildItems(input.sheet, input.config);
  const order: Order = {
    id: input.id ?? crypto.randomUUID(),
    schemaVersion: 1,
    name: collapseSpaces(input.name) || "Untitled order",
    customer: collapseSpaces(input.customer ?? ""),
    orderDate: today(now),
    dueDate: input.dueDate ?? "",
    status: "draft",
    isSample: Boolean(input.sampleId),
    sampleId: input.sampleId ?? null,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    finalizedAt: null,
    sourceName: input.sourceName,
    layout: input.config.layout,
    items: built.items,
    ledger: built.ledger,
    controlTotals: built.controlTotals,
    changes: [],
    acknowledged: {},
    importIssues: built.importIssues,
    settings: { ...defaultSettings(), customSizes: input.customSizes ?? [] },
    businessProfileId: null,
  };
  return { ...order, status: reviewStatus(order) };
}

export function reviewStatus(order: Order): "needs-review" | "draft" {
  const { errors, openWarnings } = reviewOrder(order);
  return errors.length + openWarnings.length > 0 ? "needs-review" : "draft";
}

export function getField(item: OrderItem, field: EditableField): string {
  if (field === "quantity") return item.quantity === null ? "" : String(item.quantity);
  if (field === "design" || field === "method" || field === "location") {
    return item.decorations
      .map((part) => part[field])
      .join("; ")
      .replace(/^(; )+$/, "");
  }
  return item[field];
}

function setDecorationField(item: OrderItem, field: keyof Decoration, value: string): Decoration[] {
  const parts = value.split(";").map(collapseSpaces);
  const length = Math.max(item.decorations.length, parts.length);
  return Array.from({ length }, (_, index) => ({
    design: item.decorations[index]?.design ?? "",
    method: item.decorations[index]?.method ?? "",
    location: item.decorations[index]?.location ?? "",
    [field]: parts[index] ?? "",
  })).filter((part) => part.design || part.method || part.location);
}

export type EditResult = { ok: true; item: OrderItem } | { ok: false; message: string };

/** Applies one typed value. Refuses values that would make the totals wrong. */
export function setField(
  item: OrderItem,
  field: EditableField,
  input: string,
  customSizes: readonly string[] = [],
): EditResult {
  if (field === "quantity") {
    const text = input.trim().replace(/,(?=\d{3}\b)/g, "");
    if (!/^\d+$/.test(text)) return { ok: false, message: "Type a whole number, 0 or more." };
    const quantity = Number(text);
    if (quantity > MAX_LINE_QUANTITY)
      return { ok: false, message: "A line can hold up to 100,000 garments." };
    return { ok: true, item: { ...item, quantity } };
  }
  if (field === "design" || field === "method" || field === "location") {
    return { ok: true, item: { ...item, decorations: setDecorationField(item, field, input) } };
  }
  let value = field === "notes" || field === "shipping" ? input.trim() : collapseSpaces(input);
  if (field === "size") value = normalizeSize(value, customSizes).size;
  if (field === "color") value = normalizeColor(value);
  return { ok: true, item: { ...item, [field]: value } };
}

/** Any change to the garments re-opens a finalized order. */
function touched(order: Order, patch: Partial<Order>): Order {
  const next = { ...order, ...patch, finalizedAt: null };
  return ["draft", "needs-review", "ready"].includes(order.status)
    ? { ...next, status: reviewStatus(next) }
    : next;
}

const rowsOf = (items: OrderItem[]) =>
  [...new Set(items.flatMap((item) => (item.sourceRow === null ? [] : [item.sourceRow])))].sort(
    (a, b) => a - b,
  );

function logChanges(
  field: string,
  pairs: { item: OrderItem; from: string; to: string }[],
  source: ChangeEntry["source"],
): ChangeEntry[] {
  const groups = new Map<string, { from: string; to: string; items: OrderItem[] }>();
  for (const { item, from, to } of pairs) {
    if (from === to) continue;
    const key = `${from}\u0001${to}`;
    const group = groups.get(key) ?? { from, to, items: [] };
    group.items.push(item);
    groups.set(key, group);
  }
  const at = new Date().toISOString();
  return [...groups.values()].map(({ from, to, items }) => ({
    at,
    field,
    from,
    to,
    source,
    itemIds: items.map((item) => item.id),
    rows: rowsOf(items),
  }));
}

export function editItems(
  order: Order,
  itemIds: string[],
  field: EditableField,
  value: string,
  source: ChangeEntry["source"] = itemIds.length > 1 ? "bulk" : "user",
): { ok: true; order: Order } | { ok: false; message: string } {
  const ids = new Set(itemIds);
  const pairs: { item: OrderItem; from: string; to: string }[] = [];
  let message = "";
  const items = order.items.map((item) => {
    if (!ids.has(item.id) || message) return item;
    const result = setField(item, field, value, order.settings.customSizes);
    if (!result.ok) {
      message = result.message;
      return item;
    }
    pairs.push({ item, from: getField(item, field), to: getField(result.item, field) });
    return result.item;
  });
  if (message) return { ok: false, message };
  const changes = logChanges(field, pairs, source);
  if (changes.length === 0) return { ok: true, order };
  return { ok: true, order: touched(order, { items, changes: [...order.changes, ...changes] }) };
}

export function setExcluded(
  order: Order,
  itemIds: string[],
  excluded: boolean,
  reason = "Left out by you",
): Order {
  const ids = new Set(itemIds);
  const affected = order.items.filter((item) => ids.has(item.id) && item.excluded !== excluded);
  if (affected.length === 0) return order;
  const items = order.items.map((item) =>
    ids.has(item.id) ? { ...item, excluded, excludedReason: excluded ? reason : "" } : item,
  );
  const changes = logChanges(
    "included",
    affected.map((item) => ({
      item,
      from: excluded ? "Included" : "Left out",
      to: excluded ? `Left out: ${reason}` : "Included",
    })),
    affected.length > 1 ? "bulk" : "user",
  );
  return touched(order, { items, changes: [...order.changes, ...changes] });
}

function mergeValues(order: Order, field: MergeField, from: string[], to: string): Order {
  const sources = new Set(from);
  const pairs: { item: OrderItem; from: string; to: string }[] = [];
  const items = order.items.map((item) => {
    if (field === "design") {
      if (!item.decorations.some((part) => sources.has(part.design))) return item;
      const next = {
        ...item,
        decorations: item.decorations.map((part) =>
          sources.has(part.design) ? { ...part, design: to } : part,
        ),
      };
      pairs.push({ item, from: getField(item, field), to: getField(next, field) });
      return next;
    }
    if (!sources.has(item[field])) return item;
    pairs.push({ item, from: item[field], to });
    return { ...item, [field]: to };
  });
  const settings = { ...order.settings };
  if (field === "product") {
    settings.personalization = { ...settings.personalization };
    for (const value of from) {
      const rule = settings.personalization[value];
      // The joined product keeps the rule its garments already had.
      if (rule && value !== to) settings.personalization[to] ??= rule;
      if (value !== to) delete settings.personalization[value];
    }
  }
  return touched(order, {
    items,
    settings,
    changes: [...order.changes, ...logChanges(field, pairs, "bulk")],
  });
}

/** Turns lines that are one garment with several prints into a single line. */
function mergePrints(order: Order, itemIds: string[]): Order {
  const ids = new Set(itemIds);
  const group = order.items.filter((item) => ids.has(item.id));
  const [first, ...rest] = group;
  if (!first || rest.length === 0) return order;
  const restIds = new Set(rest.map((item) => item.id));
  const merged: OrderItem = { ...first, decorations: group.flatMap((item) => item.decorations) };
  const items = order.items.map((item) => {
    if (item.id === first.id) return merged;
    return restIds.has(item.id)
      ? { ...item, excluded: true, excludedReason: "Combined into one garment with several prints" }
      : item;
  });
  const changes = logChanges(
    "design",
    [{ item: first, from: getField(first, "design"), to: getField(merged, "design") }],
    "user",
  );
  const excluded = logChanges(
    "included",
    rest.map((item) => ({ item, from: "Included", to: "Combined into one garment" })),
    "user",
  );
  return touched(order, { items, changes: [...order.changes, ...changes, ...excluded] });
}

export function applyFix(order: Order, fix: FixAction): Order {
  switch (fix.type) {
    case "set": {
      const result = editItems(order, fix.itemIds, fix.field, fix.value, "bulk");
      return result.ok ? result.order : order;
    }
    case "merge-values":
      return mergeValues(order, fix.field, fix.from, fix.to);
    case "merge-prints":
      return mergePrints(order, fix.itemIds);
    case "exclude":
      return setExcluded(order, fix.itemIds, true, fix.reason);
    case "add-custom-size":
      return touched(order, {
        settings: {
          ...order.settings,
          customSizes: [...new Set([...order.settings.customSizes, fix.size])],
        },
      });
    case "same-name":
      return touched(order, {
        settings: {
          ...order.settings,
          sameNameOverrides: {
            ...order.settings.sameNameOverrides,
            ...Object.fromEntries(fix.names.map((name) => [name, fix.rule])),
          },
        },
      });
  }
}

export function addItem(order: Order, patch: Partial<OrderItem> = {}): Order {
  const item = { ...emptyItem(`m${crypto.randomUUID().slice(0, 8)}`), ...patch };
  const changes = logChanges("line", [{ item, from: "", to: "Added by you" }], "user");
  return touched(order, { items: [...order.items, item], changes: [...order.changes, ...changes] });
}

export function updateSettings(order: Order, patch: Partial<OrderSettings>): Order {
  const settings = { ...order.settings, ...patch };
  const cosmetic = Object.keys(patch).every((key) =>
    ["packingGroupBy", "productionNotes", "artworkRefs"].includes(key),
  );
  return cosmetic ? { ...order, settings } : touched(order, { settings });
}

export function acknowledge(order: Order, issueIds: string[]): Order {
  const at = new Date().toISOString();
  const acknowledged = { ...order.acknowledged };
  for (const id of issueIds) acknowledged[id] = at;
  const next = { ...order, acknowledged };
  return ["draft", "needs-review"].includes(order.status)
    ? { ...next, status: reviewStatus(next) }
    : next;
}

export function unacknowledge(order: Order, issueId: string): Order {
  const acknowledged = { ...order.acknowledged };
  delete acknowledged[issueId];
  return touched(order, { acknowledged });
}

export interface FinalizeCheck {
  ok: boolean;
  reasons: string[];
}

export function canFinalize(order: Order): FinalizeCheck {
  const review = reviewOrder(order);
  const reasons: string[] = [];
  const say = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  if (review.errors.length > 0)
    reasons.push(`Fix ${say(review.errors.length, "error", "errors")}.`);
  if (review.openWarnings.length > 0) {
    reasons.push(`Review ${say(review.openWarnings.length, "warning", "warnings")}.`);
  }
  if (review.errors.length === 0 && !reconcile(order).ok) {
    reasons.push(
      "The garment counts on the documents don't match. Contact support before producing this order.",
    );
  }
  return { ok: reasons.length === 0, reasons };
}

export function finalizeOrder(order: Order): Order {
  const check = canFinalize(order);
  if (!check.ok) throw new Error(check.reasons.join(" "));
  const early = ["draft", "needs-review"].includes(order.status);
  return {
    ...order,
    finalizedAt: new Date().toISOString(),
    status: early ? "ready" : order.status,
  };
}

export function duplicateOrder(order: Order): Order {
  const now = new Date().toISOString();
  return {
    ...structuredClone(order),
    id: crypto.randomUUID(),
    name: `${order.name} (copy)`,
    createdAt: now,
    updatedAt: now,
    orderDate: today(),
    finalizedAt: null,
    status: reviewStatus(order),
  };
}
