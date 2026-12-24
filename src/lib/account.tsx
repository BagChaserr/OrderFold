"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { PLANS, type PlanId, type PlanLimits } from "@/core/billing/plans";
import { api } from "@/lib/http";
import { IS_LOCAL } from "@/lib/mode";
import { createRepository, type Repository } from "@/lib/store";

export interface AccountInfo {
  signedIn: boolean;
  email: string | null;
  workspace: { id: string; name: string; role: "owner" | "member" } | null;
  /** The person's own workspace and any team they joined. */
  workspaces: { id: string; name: string; role: "owner" | "member" }[];
  plan: PlanId;
  usage: { ordersThisMonth: number; savedOrders: number };
  subscription: {
    status: string;
    cancelAtPeriodEnd: boolean;
    currentPeriodEnd: string | null;
  } | null;
  /** Orders unlocked with a one-time purchase. */
  passes: string[];
  /** Stripe keys and prices are configured on the server. */
  billingReady: boolean;
}

const SIGNED_OUT: AccountInfo = {
  signedIn: false,
  email: null,
  workspace: null,
  workspaces: [],
  plan: "free",
  usage: { ordersThisMonth: 0, savedOrders: 0 },
  subscription: null,
  passes: [],
  billingReady: false,
};

/** Local mode has no accounts or billing, so every feature is on. */
const LOCAL_LIMITS: PlanLimits = PLANS.business.limits;

interface AccountContextValue {
  account: AccountInfo;
  loading: boolean;
  error: string | null;
  limits: PlanLimits;
  repository: Repository;
  refresh: () => Promise<void>;
}

const Context = createContext<AccountContextValue | null>(null);

export function AccountProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<AccountInfo>(SIGNED_OUT);
  const [loading, setLoading] = useState(!IS_LOCAL);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (IS_LOCAL) return;
    try {
      setAccount((await (await api("/api/account")).json()) as AccountInfo);
      setError(null);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Your account couldn't be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Loading the account is a request to an outside system, which is what effects are for.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const repository = useMemo(() => createRepository(account.signedIn), [account.signedIn]);
  const value = useMemo<AccountContextValue>(
    () => ({
      account,
      loading,
      error,
      limits: IS_LOCAL ? LOCAL_LIMITS : PLANS[account.plan].limits,
      repository,
      refresh,
    }),
    [account, loading, error, repository, refresh],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAccount(): AccountContextValue {
  const value = useContext(Context);
  if (!value) throw new Error("useAccount needs an AccountProvider");
  return value;
}
