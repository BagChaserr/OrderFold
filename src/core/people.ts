import type { Order, OrderItem } from "./types";
import { nameKey } from "./normalize/text";

export interface Recipient {
  id: string;
  name: string;
  /** False for garments with no customer name. */
  named: boolean;
  items: OrderItem[];
}

export interface PeopleResult {
  recipients: Recipient[];
  /** Names on several rows with nothing to show whether they are one person. */
  undecided: { name: string; key: string; itemIds: string[]; rows: number[] }[];
  /** Same name, but different emails, phones or order IDs. */
  keptApart: { name: string; key: string; itemIds: string[]; rows: number[]; count: number }[];
}

const phoneKey = (value: string) => value.replace(/\D/g, "").slice(-10);

const rowsOf = (items: OrderItem[]) => [
  ...new Set(items.flatMap((item) => (item.sourceRow === null ? [] : [item.sourceRow]))),
];

/**
 * Decides which items belong to the same person. Rows are joined when the name matches AND an
 * email, phone or order ID also matches, or when they came from the same spreadsheet row. A
 * matching name on its own is never enough: those rows stay separate until the user decides.
 */
export function groupPeople(order: Pick<Order, "items" | "settings">): PeopleResult {
  const active = order.items.filter((item) => !item.excluded);
  const byName = new Map<string, OrderItem[]>();
  for (const item of active) {
    const key = nameKey(item.name);
    const list = byName.get(key);
    if (list) list.push(item);
    else byName.set(key, [item]);
  }

  const recipients: Recipient[] = [];
  const undecided: PeopleResult["undecided"] = [];
  const keptApart: PeopleResult["keptApart"] = [];

  for (const [key, items] of byName) {
    if (key === "") {
      recipients.push({ id: "unnamed", name: "", named: false, items });
      continue;
    }

    // Union-find over the strong links.
    const parent = items.map((_, index) => index);
    const find = (index: number): number => {
      while (parent[index] !== index) {
        parent[index] = parent[parent[index]!]!;
        index = parent[index]!;
      }
      return index;
    };
    const links = new Map<string, number>();
    items.forEach((item, index) => {
      const keys = [
        item.sourceRow === null ? "" : `row:${item.sourceRow}`,
        item.email ? `email:${item.email.toLowerCase()}` : "",
        phoneKey(item.phone).length >= 7 ? `phone:${phoneKey(item.phone)}` : "",
        item.orderRef ? `order:${item.orderRef.toLowerCase()}` : "",
      ];
      for (const link of keys) {
        if (link === "") continue;
        const other = links.get(link);
        if (other === undefined) links.set(link, index);
        else parent[find(index)] = find(other);
      }
    });
    let clusters = new Map<number, OrderItem[]>();
    items.forEach((item, index) => {
      const root = find(index);
      const cluster = clusters.get(root);
      if (cluster) cluster.push(item);
      else clusters.set(root, [item]);
    });

    if (clusters.size > 1) {
      const rule = order.settings.sameNameOverrides[key] ?? order.settings.sameName;
      const identified = [...clusters.values()].filter((cluster) =>
        cluster.some((item) => item.email || phoneKey(item.phone).length >= 7 || item.orderRef),
      ).length;
      const info = {
        name: items[0]!.name,
        key,
        itemIds: items.map((item) => item.id),
        rows: rowsOf(items),
      };
      if (rule === "combine") clusters = new Map([[0, items]]);
      else if (rule === "ask" && identified < clusters.size) undecided.push(info);
      else if (rule === "ask") keptApart.push({ ...info, count: clusters.size });
    }

    for (const cluster of clusters.values()) {
      // The first item's id keeps two people with one name distinct and stable.
      recipients.push({
        id: `${key}~${cluster[0]!.id}`,
        name: cluster[0]!.name,
        named: true,
        items: cluster,
      });
    }
  }
  return { recipients, undecided, keptApart };
}
