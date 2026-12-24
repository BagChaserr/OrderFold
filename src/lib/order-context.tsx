"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Order } from "@/core/types";
import { reviewOrder, type ReviewState } from "@/core/validate/validate";
import { reconcile, type Reconciliation } from "@/core/reconcile";
import { useAccount } from "@/lib/account";
import { StoreError } from "@/lib/store/types";
import { UpgradeError, type UpgradeInfo } from "@/lib/http";

export type SaveState = "saved" | "saving" | "unsaved" | "error";

interface OrderContextValue {
  order: Order;
  review: ReviewState;
  counts: Reconciliation;
  update: (change: (order: Order) => Order) => void;
  undo: () => void;
  canUndo: boolean;
  saveState: SaveState;
  saveError: string | null;
  /** Set when the plan's saved-order limit stopped the save. */
  saveUpgrade: UpgradeInfo | null;
  retrySave: () => void;
  /** Resolves once everything on screen is stored. */
  flush: () => Promise<void>;
}

const Context = createContext<OrderContextValue | null>(null);
const UNDO_LIMIT = 50;

export function OrderProvider({ initial, children }: { initial: Order; children: ReactNode }) {
  const { repository } = useAccount();
  const [order, setOrder] = useState(initial);
  const [history, setHistory] = useState<Order[]>([]);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveUpgrade, setSaveUpgrade] = useState<UpgradeInfo | null>(null);
  const latest = useRef(initial);
  const stored = useRef(initial);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const save = useCallback((): Promise<void> => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    // Saves run one at a time, so an older version can never land after a newer one.
    const run = queue.current.then(async () => {
      const target = latest.current;
      if (target === stored.current) return;
      setSaveState("saving");
      try {
        await repository.saveOrder(target);
        stored.current = target;
        setSaveState(latest.current === target ? "saved" : "unsaved");
        setSaveError(null);
        setSaveUpgrade(null);
      } catch (error) {
        setSaveState("error");
        setSaveUpgrade(error instanceof UpgradeError ? error.info : null);
        setSaveError(
          error instanceof StoreError || error instanceof UpgradeError
            ? error.message
            : "Your last change wasn't saved.",
        );
        throw error;
      }
    });
    queue.current = run.catch(() => undefined);
    return run;
  }, [repository]);

  const commit = useCallback(
    (next: Order) => {
      latest.current = next;
      setOrder(next);
      setSaveState("unsaved");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(
        () => void save().catch(() => undefined),
        next.items.length > 2_000 ? 2_500 : 700,
      );
    },
    [save],
  );

  const update = useCallback(
    (change: (order: Order) => Order) => {
      const previous = latest.current;
      const changed = change(previous);
      if (changed === previous) return;
      setHistory((entries) => [...entries.slice(-(UNDO_LIMIT - 1)), previous]);
      commit({ ...changed, updatedAt: new Date().toISOString() });
    },
    [commit],
  );

  const undo = useCallback(() => {
    const previous = history.at(-1);
    if (!previous) return;
    setHistory((entries) => entries.slice(0, -1));
    commit({ ...previous, updatedAt: new Date().toISOString() });
  }, [commit, history]);

  useEffect(() => {
    const onHide = () => {
      if (latest.current !== stored.current) void save().catch(() => undefined);
    };
    const onUnload = (event: BeforeUnloadEvent) => {
      if (latest.current !== stored.current) event.preventDefault();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("beforeunload", onUnload);
      onHide();
    };
  }, [save]);

  const review = useMemo(() => reviewOrder(order), [order]);
  const counts = useMemo(() => reconcile(order), [order]);
  const retrySave = useCallback(() => void save().catch(() => undefined), [save]);

  const value = useMemo<OrderContextValue>(
    () => ({
      order,
      review,
      counts,
      update,
      undo,
      canUndo: history.length > 0,
      saveState,
      saveError,
      saveUpgrade,
      retrySave,
      flush: save,
    }),
    [
      order,
      review,
      counts,
      update,
      undo,
      history.length,
      saveState,
      saveError,
      saveUpgrade,
      retrySave,
      save,
    ],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useOrder(): OrderContextValue {
  const value = useContext(Context);
  if (!value) throw new Error("useOrder needs an OrderProvider");
  return value;
}
