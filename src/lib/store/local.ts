import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { ImportTemplate } from "@/core/schema";
import type { BusinessProfile, Order } from "@/core/types";
import {
  summarizeOrder,
  StoreError,
  type ExportRecord,
  type OrderListItem,
  type Repository,
} from "./types";

interface Schema extends DBSchema {
  orders: { key: string; value: { id: string; order: Order; summary: OrderListItem } };
  templates: { key: string; value: ImportTemplate };
  profiles: { key: string; value: BusinessProfile };
  exports: { key: string; value: ExportRecord; indexes: { orderId: string } };
}

let connection: Promise<IDBPDatabase<Schema>> | null = null;

function database() {
  connection ??= openDB<Schema>("orderfold", 1, {
    upgrade(db) {
      db.createObjectStore("orders", { keyPath: "id" });
      db.createObjectStore("templates", { keyPath: "id" });
      db.createObjectStore("profiles", { keyPath: "id" });
      db.createObjectStore("exports", { keyPath: "id" }).createIndex("orderId", "orderId");
    },
  }).catch(() => {
    connection = null;
    throw new StoreError(
      "This browser is blocking storage, so orders can't be saved here. Private windows and strict privacy settings can cause this.",
    );
  });
  return connection;
}

const newest = (a: { updatedAt: string }, b: { updatedAt: string }) =>
  b.updatedAt.localeCompare(a.updatedAt);

/** Keeps orders in this browser's IndexedDB. Nothing leaves the device. */
export const localRepository: Repository = {
  async listOrders() {
    const rows = await (await database()).getAll("orders");
    return rows.map((row) => row.summary).sort(newest);
  },
  async getOrder(id) {
    return (await (await database()).get("orders", id))?.order ?? null;
  },
  async saveOrder(order) {
    try {
      await (
        await database()
      ).put("orders", { id: order.id, order, summary: summarizeOrder(order) });
    } catch (error) {
      if (error instanceof DOMException && error.name === "QuotaExceededError") {
        throw new StoreError(
          "This browser is out of storage space. Delete old orders and try again.",
        );
      }
      throw error;
    }
  },
  async patchOrder(id, patch) {
    const db = await database();
    const row = await db.get("orders", id);
    if (!row) throw new StoreError("That order no longer exists.", "not-found");
    const order = { ...row.order, ...patch, updatedAt: new Date().toISOString() };
    await db.put("orders", { id, order, summary: summarizeOrder(order) });
  },
  async deleteOrder(id) {
    const db = await database();
    const tx = db.transaction(["orders", "exports"], "readwrite");
    await tx.objectStore("orders").delete(id);
    for (const key of await tx.objectStore("exports").index("orderId").getAllKeys(id)) {
      await tx.objectStore("exports").delete(key);
    }
    await tx.done;
  },
  async listTemplates() {
    return (await (await database()).getAll("templates")).sort(newest);
  },
  async saveTemplate(template) {
    await (await database()).put("templates", template);
  },
  async deleteTemplate(id) {
    await (await database()).delete("templates", id);
  },
  async listProfiles() {
    return (await (await database()).getAll("profiles")).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  },
  async saveProfile(profile) {
    const tx = (await database()).transaction("profiles", "readwrite");
    const others = (await tx.store.getAll()).filter((entry) => entry.id !== profile.id);
    const isDefault = profile.isDefault || others.length === 0;
    if (isDefault)
      for (const other of others)
        if (other.isDefault) await tx.store.put({ ...other, isDefault: false });
    await tx.store.put({ ...profile, isDefault });
    await tx.done;
  },
  async deleteProfile(id) {
    await (await database()).delete("profiles", id);
  },
  async listExports(orderId) {
    const db = await database();
    const rows = orderId
      ? await db.getAllFromIndex("exports", "orderId", orderId)
      : await db.getAll("exports");
    return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  async addExport(record) {
    await (await database()).put("exports", record);
  },
};

export async function clearLocalData(): Promise<void> {
  const db = await database();
  const tx = db.transaction(["orders", "templates", "profiles", "exports"], "readwrite");
  await Promise.all(
    ["orders", "templates", "profiles", "exports"].map((name) =>
      tx.objectStore(name as "orders").clear(),
    ),
  );
  await tx.done;
}
