import "server-only";
import { acceptedItems, sumQuantity } from "@/core/aggregate";
import { PLAN_ORDER, PLANS, type PlanId } from "@/core/billing/plans";
import { orderSchema, parseOrder } from "@/core/schema";
import { reviewOrder } from "@/core/validate/validate";
import type { Order } from "@/core/types";
import type { OrderListItem } from "@/lib/store/types";
import type { Account } from "./account";
import { HttpError, notFound } from "./http";
import { adminClient } from "./supabase";

const PAGE = 1_000;

/** Everything here filters by the caller's workspace, which came from their session. */
export async function listOrders(account: Account): Promise<OrderListItem[]> {
  const orders: OrderListItem[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await adminClient()
      .from("orders")
      .select(
        "id, name, customer, status, order_date, due_date, garments, open_issues, created_at, updated_at",
      )
      .eq("workspace_id", account.workspace.id)
      .order("updated_at", { ascending: false })
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    for (const row of data) {
      orders.push({
        id: row.id,
        name: row.name,
        customer: row.customer,
        status: row.status,
        orderDate: row.order_date ?? "",
        dueDate: row.due_date ?? "",
        garments: row.garments,
        openIssues: row.open_issues,
        isSample: false,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      });
    }
    if (data.length < PAGE) return orders;
  }
}

export async function loadOrder(
  account: Account,
  id: string,
): Promise<{ order: Order; version: number } | null> {
  const { data, error } = await adminClient().rpc("load_order", {
    p_workspace: account.workspace.id,
    p_id: id,
  });
  if (error) throw error;
  if (!data) return null;
  const { order, version } = data as { order: unknown; version: number };
  return { order: parseOrder(order), version };
}

const nextPlanWith = (plan: PlanId, test: (id: PlanId) => boolean) =>
  PLAN_ORDER.slice(PLAN_ORDER.indexOf(plan) + 1).find(test) ?? null;

export function savedOrdersFull(plan: PlanId): HttpError {
  const limit = PLANS[plan].limits.savedOrders;
  const message = `${PLANS[plan].name} keeps ${limit.toLocaleString("en-US")} saved orders. Delete one you don't need, or upgrade.`;
  return new HttpError(402, message, "limit", {
    message,
    reason: "none",
    upgradeTo: nextPlanWith(plan, (id) => PLANS[id].limits.savedOrders > limit),
    passHelps: false,
  });
}

export async function saveOrder(
  account: Account,
  order: Order,
  version: number | null,
): Promise<number> {
  const clean = orderSchema.parse(order) as Order;
  if (clean.isSample) throw new HttpError(400, "Sample orders stay in your browser.");
  const review = reviewOrder(clean);
  const { items, ...doc } = clean;
  const { data, error } = await adminClient().rpc("save_order", {
    p_user: account.userId,
    p_workspace: account.workspace.id,
    p_order: doc,
    p_items: items,
    p_garments: sumQuantity(acceptedItems(clean)),
    p_open_issues: review.errors.length + review.openWarnings.length,
    p_limit: account.limits.savedOrders,
    p_version: version,
  });
  if (!error) return data as number;
  if (error.code === "OF003") throw savedOrdersFull(account.plan);
  if (error.code === "OF004")
    throw new HttpError(
      409,
      "This order was changed in another tab or by a teammate. Reload to see their version. Your last change here isn't saved.",
      "conflict",
    );
  if (error.code === "OF001" || error.code === "OF002") throw notFound("order");
  throw error;
}
