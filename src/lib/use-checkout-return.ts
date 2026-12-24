"use client";

import { useSearchParams } from "next/navigation";
import { useEffect } from "react";

/** Stripe tells the server about a purchase a moment after the customer comes back, so ask a few times. */
export function useCheckoutReturn(done: boolean, refresh: () => Promise<void>): boolean {
  const returned = useSearchParams().get("checkout") === "done";
  useEffect(() => {
    if (!returned || done) return;
    const timers = [1500, 4000, 9000].map((delay) => setTimeout(() => void refresh(), delay));
    return () => timers.forEach(clearTimeout);
  }, [returned, done, refresh]);
  return returned;
}
