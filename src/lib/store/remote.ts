import { api } from "@/lib/http";
import type { Order } from "@/core/types";
import { StoreError, type Repository } from "./types";

const get = async <T>(path: string): Promise<T> => (await (await api(path)).json()) as T;

/** The version of each order this tab last read or saved, so it can't overwrite a teammate's work. */
const versions = new Map<string, number>();
/** Saves on their way to the server. Reading an order waits for them, or it would show old data. */
const saving = new Map<string, Promise<void>>();

/** Orders in the signed-in user's workspace, through this app's API. */
export const remoteRepository: Repository = {
  listOrders: () => get("/api/orders"),
  async getOrder(id) {
    // A failed save is reported where it was made. Here it only has to be over.
    await saving.get(id)?.catch(() => undefined);
    try {
      const { order, version } = await get<{ order: Order; version: number }>(
        `/api/orders/${encodeURIComponent(id)}`,
      );
      versions.set(id, version);
      return order;
    } catch (error) {
      if (error instanceof StoreError && error.code === "not-found") return null;
      throw error;
    }
  },
  async saveOrder(order) {
    const earlier = saving.get(order.id)?.catch(() => undefined);
    const save = (async () => {
      await earlier;
      const response = await api("/api/orders", {
        json: { order, version: versions.get(order.id) ?? null },
      });
      versions.set(order.id, ((await response.json()) as { version: number }).version);
    })();
    saving.set(order.id, save);
    try {
      await save;
    } finally {
      if (saving.get(order.id) === save) saving.delete(order.id);
    }
  },
  async patchOrder(id, patch) {
    await api(`/api/orders/${encodeURIComponent(id)}`, { method: "PATCH", json: patch });
  },
  async deleteOrder(id) {
    await api(`/api/orders/${encodeURIComponent(id)}`, { method: "DELETE" });
  },
  listTemplates: () => get("/api/templates"),
  async saveTemplate(template) {
    await api("/api/templates", { json: template });
  },
  async deleteTemplate(id) {
    await api(`/api/templates?id=${encodeURIComponent(id)}`, { method: "DELETE" });
  },
  listProfiles: () => get("/api/profiles"),
  async saveProfile(profile) {
    await api("/api/profiles", { json: profile });
  },
  async deleteProfile(id) {
    await api(`/api/profiles?id=${encodeURIComponent(id)}`, { method: "DELETE" });
  },
  listExports: (orderId) =>
    get(`/api/exports${orderId ? `?orderId=${encodeURIComponent(orderId)}` : ""}`),
  // The server records an export when it renders the file.
  async addExport() {},
};
