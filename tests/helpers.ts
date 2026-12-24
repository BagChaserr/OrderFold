import type { ImportConfig, Order, RawSheet } from "@/core/types";
import { detectImport } from "@/core/build/detect";
import { parseDelimitedText } from "@/core/import/text-table";
import { createOrder } from "@/core/order";

export const sheet = (text: string): RawSheet => parseDelimitedText(text.trim(), "Test");

export function orderFrom(
  text: string | RawSheet,
  change?: (config: ImportConfig) => ImportConfig,
): Order {
  const source = typeof text === "string" ? sheet(text) : text;
  const { config } = detectImport(source);
  return createOrder({
    sheet: source,
    config: change ? change(config) : config,
    name: "Test order",
    sourceName: "test.csv",
    id: "test-order",
  });
}

export const codes = (issues: { code: string }[]) => issues.map((issue) => issue.code).sort();

/** Small seeded generator, so a failing random case can be repeated. */
export function random(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
  return {
    int: (max: number) => Math.floor(next() * max),
    pick: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!,
    chance: (probability: number) => next() < probability,
  };
}
