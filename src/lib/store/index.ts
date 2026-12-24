import type { Order } from "@/core/types";
import { localRepository } from "./local";
import { remoteRepository } from "./remote";
import type { Repository } from "./types";

export * from "./types";

/**
 * Signed-in users' orders live on the server. Samples always stay in the browser, so demonstrations
 * never use up saved orders or mix with real ones.
 */
export function createRepository(signedIn: boolean): Repository {
  if (!signedIn) return localRepository;
  return {
    ...remoteRepository,
    async listOrders() {
      const [remote, local] = await Promise.all([
        remoteRepository.listOrders(),
        localRepository.listOrders().catch(() => []),
      ]);
      return [...remote, ...local.filter((order) => order.isSample)];
    },
    async getOrder(id) {
      const local = await localRepository.getOrder(id).catch(() => null);
      if (local?.isSample) return local;
      // A local copy of someone's own order is one they haven't moved into the account yet.
      return (await remoteRepository.getOrder(id)) ?? local;
    },
    saveOrder: (order: Order) =>
      (order.isSample ? localRepository : remoteRepository).saveOrder(order),
    async patchOrder(id, patch) {
      const local = await localRepository.getOrder(id).catch(() => null);
      return (local?.isSample ? localRepository : remoteRepository).patchOrder(id, patch);
    },
    async deleteOrder(id) {
      const local = await localRepository.getOrder(id).catch(() => null);
      if (local) await localRepository.deleteOrder(id);
      if (!local?.isSample) await remoteRepository.deleteOrder(id);
    },
  };
}

/** Orders made before signing in, which the user can move into the account. */
export async function unsyncedOrders(): Promise<Order[]> {
  const list = await localRepository.listOrders().catch(() => []);
  const orders = await Promise.all(
    list.filter((order) => !order.isSample).map((order) => localRepository.getOrder(order.id)),
  );
  return orders.filter((order): order is Order => order !== null);
}
