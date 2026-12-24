import { api } from "@/lib/http";
import { StoreError, type Repository } from "./types";

const get = async <T>(path: string): Promise<T> => (await (await api(path)).json()) as T;

/** Orders in the signed-in user's workspace, through this app's API. */
export const remoteRepository: Repository = {
  listOrders: () => get("/api/orders"),
  async getOrder(id) {
    try {
      return await get(`/api/orders/${encodeURIComponent(id)}`);
    } catch (error) {
      if (error instanceof StoreError && error.code === "not-found") return null;
      throw error;
    }
  },
  async saveOrder(order) {
    await api("/api/orders", { json: order });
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
