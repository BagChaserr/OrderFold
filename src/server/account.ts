import "server-only";
import { PLANS, type PlanId, type PlanLimits } from "@/core/billing/plans";
import { usagePeriod } from "@/core/billing/entitlements";
import type { AccountInfo } from "@/lib/account";
import { billingReady } from "./billing";
import { signedOut } from "./http";
import { adminClient, userClient } from "./supabase";

interface WorkspaceRow {
  id: string;
  name: string;
  role: "owner" | "member";
  active: boolean;
  plan: PlanId;
  status: string;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: string | null;
  customerId: string | null;
  subscriptionId: string | null;
  ordersThisMonth: number;
  savedOrders: number;
  passes: string[];
}

export interface Account {
  userId: string;
  email: string;
  workspace: WorkspaceRow;
  plan: PlanId;
  limits: PlanLimits;
  /** Every workspace the person can open. */
  workspaces: { id: string; name: string; role: "owner" | "member" }[];
}

/** Stripe retries a failed payment for a while. The plan stays on until Stripe gives up. */
const PAID_STATUSES = ["active", "trialing", "past_due"];
export const effectivePlan = (row: Pick<WorkspaceRow, "plan" | "status">): PlanId =>
  PAID_STATUSES.includes(row.status) ? row.plan : "free";

/** A team member loses the shared workspace if its plan stops including a team. */
export function openWorkspaces<T extends Pick<WorkspaceRow, "plan" | "status" | "role">>(
  rows: T[],
): T[] {
  return rows.filter((row) => row.role === "owner" || PLANS[effectivePlan(row)].limits.members > 1);
}

/** Who is asking, checked against the signature of their session. Null when nobody is logged in. */
export async function currentAccount(): Promise<Account | null> {
  const client = await userClient();
  const { data } = await client.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  const { data: rows, error } = await adminClient().rpc("account_context", {
    p_user: claims.sub,
    p_period: usagePeriod(),
  });
  if (error) throw error;
  // Empty when the account was deleted while a session was still open.
  const open = openWorkspaces(rows as WorkspaceRow[]);
  const workspace = open[0];
  if (!workspace) return null;
  const plan = effectivePlan(workspace);
  return {
    userId: claims.sub,
    email: String(claims.email ?? ""),
    workspace,
    plan,
    limits: PLANS[plan].limits,
    workspaces: open.map(({ id, name, role }) => ({ id, name, role })),
  };
}

export async function requireAccount(): Promise<Account> {
  const account = await currentAccount();
  if (!account) throw signedOut();
  return account;
}

export function accountInfo(account: Account | null): AccountInfo {
  if (!account) {
    return {
      signedIn: false,
      email: null,
      workspace: null,
      workspaces: [],
      plan: "free",
      usage: { ordersThisMonth: 0, savedOrders: 0 },
      subscription: null,
      passes: [],
      billingReady: billingReady(),
    };
  }
  const { workspace } = account;
  return {
    signedIn: true,
    email: account.email,
    workspace: { id: workspace.id, name: workspace.name, role: workspace.role },
    workspaces: account.workspaces,
    plan: account.plan,
    usage: { ordersThisMonth: workspace.ordersThisMonth, savedOrders: workspace.savedOrders },
    subscription: workspace.subscriptionId
      ? {
          status: workspace.status,
          cancelAtPeriodEnd: workspace.cancelAtPeriodEnd,
          currentPeriodEnd: workspace.currentPeriodEnd,
        }
      : null,
    passes: workspace.passes,
    billingReady: billingReady(),
  };
}
