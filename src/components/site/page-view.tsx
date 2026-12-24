"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { track } from "@/lib/analytics";

/** Reports the page path only: no query string, referrer or visitor ID. */
export function PageView() {
  const page = usePathname();
  useEffect(() => track({ name: "landing_view", page }), [page]);
  return null;
}
