"use client";

import { useCallback, useSyncExternalStore } from "react";
import { DEFAULT_RENDER_OPTIONS, type RenderOptions } from "@/core/documents/types";
import { renderOptionsSchema } from "@/core/schema";

export type PrintPrefs = Omit<RenderOptions, "branding" | "limit">;

const KEY = "orderfold:print";
const { branding: _branding, ...DEFAULTS } = DEFAULT_RENDER_OPTIONS;
void _branding;
let cached: { text: string | null; value: PrintPrefs } = { text: null, value: DEFAULTS };
const listeners = new Set<() => void>();

function read(): PrintPrefs {
  let text: string | null = null;
  try {
    text = localStorage.getItem(KEY);
  } catch {
    return cached.value;
  }
  if (text !== cached.text) {
    let value = DEFAULTS;
    try {
      const parsed = renderOptionsSchema.safeParse(JSON.parse(text ?? "null"));
      if (parsed.success) value = parsed.data;
    } catch {
      // Unreadable settings fall back to the defaults.
    }
    cached = { text, value };
  }
  return cached.value;
}

/** Paper size, label format and other print choices, remembered in this browser. */
export function usePrintPrefs(): [PrintPrefs, (patch: Partial<PrintPrefs>) => void] {
  const value = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    read,
    () => DEFAULTS,
  );
  const set = useCallback((patch: Partial<PrintPrefs>) => {
    const next = { ...read(), ...patch };
    const text = JSON.stringify(next);
    cached = { text, value: next };
    try {
      localStorage.setItem(KEY, text);
    } catch {
      // The choice still applies until the page closes.
    }
    for (const listener of listeners) listener();
  }, []);
  return [value, set];
}
