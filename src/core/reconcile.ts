import type { Order } from "./types";
import {
  acceptedItems,
  buildPacking,
  buildProduction,
  buildPurchasing,
  quantityOf,
} from "./aggregate";

export interface ReconciliationCheck {
  label: string;
  value: number;
  ok: boolean;
  help: string;
}

export interface Reconciliation {
  ok: boolean;
  expected: number;
  checks: ReconciliationCheck[];
  operations: number;
  multiPrintGarments: number;
}

/**
 * Compares the garment count of every document with the accepted items. Each side is added up from
 * the document's own printed cells rather than its stored total, so a grouping bug can't hide.
 */
export function reconcile(order: Order): Reconciliation {
  const expected = order.items.reduce(
    (sum, item) => (item.excluded || quantityOf(item) <= 0 ? sum : sum + quantityOf(item)),
    0,
  );
  const purchasing = buildPurchasing(order);
  const production = buildProduction(order);
  const packing = buildPacking(order);

  const matrixCells = purchasing.garments.reduce(
    (sum, garment) =>
      sum +
      garment.colors.reduce(
        (inner, color) =>
          inner + garment.sizes.reduce((cells, size) => cells + (color.bySize[size] ?? 0), 0),
        0,
      ),
    0,
  );
  const lineCells = purchasing.lines.reduce((sum, line) => sum + line.quantity, 0);
  const jobCells = production.jobs.reduce(
    (sum, job) =>
      sum +
      job.rows.reduce(
        (inner, row) =>
          inner + job.sizes.reduce((cells, size) => cells + (row.bySize[size] ?? 0), 0),
        0,
      ),
    0,
  );
  // Jobs count a two-print garment twice, so the repeats come off to get physical garments.
  const repeats = acceptedItems(order).reduce(
    (sum, item) => sum + quantityOf(item) * Math.max(0, item.decorations.length - 1),
    0,
  );
  const packed = packing.reduce(
    (sum, slip) => sum + slip.items.reduce((inner, item) => inner + quantityOf(item), 0),
    0,
  );

  const checks: ReconciliationCheck[] = [
    { label: "Accepted order lines", value: acceptedItems(order).reduce((sum, item) => sum + quantityOf(item), 0), ok: true, help: "Every included line in the order" },
    { label: "Purchasing list", value: lineCells, ok: lineCells === expected && matrixCells === expected, help: "Garments to buy" },
    { label: "Production sheets", value: jobCells - repeats, ok: jobCells - repeats === expected && production.garments === expected, help: "Garments to decorate, each counted once" },
    { label: "Packing slips", value: packed, ok: packed === expected, help: "Garments packed for customers" },
  ]; // prettier-ignore
  return {
    ok: checks.every((check) => check.ok && check.value === expected),
    expected,
    checks,
    operations: production.operations,
    multiPrintGarments: production.multiPrintGarments,
  };
}
