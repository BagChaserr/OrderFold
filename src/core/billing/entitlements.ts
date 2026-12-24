import type { DocKind } from "../documents/types";
import { DOC_INFO } from "../documents/types";
import type { ExportFormat } from "../export";
import { ORDER_PASS, PLAN_ORDER, PLANS, type PlanId } from "./plans";

export type DenyReason = "document" | "format" | "garments" | "orders" | "none";

export interface ExportRequest {
  plan: PlanId;
  isSample: boolean;
  hasPass: boolean;
  garments: number;
  kind: DocKind | "all";
  format: ExportFormat;
  /** Different orders already exported this month, without this one. */
  ordersUsed: number;
}

export type Decision =
  | { allowed: true; branding: boolean; via: "sample" | "pass" | "plan" }
  | {
      allowed: false;
      reason: DenyReason;
      message: string;
      upgradeTo: PlanId | null;
      passHelps: boolean;
    };

const allows = (
  limits: { documents: DocKind[]; formats: ExportFormat[] },
  kind: DocKind | "all",
  format: ExportFormat,
) =>
  limits.formats.includes(format) &&
  (kind === "all" ? format === "zip" : limits.documents.includes(kind));

/** The one place that decides whether an export may happen. The server calls it before rendering. */
export function decideExport(request: ExportRequest): Decision {
  const { plan, kind, format, garments } = request;
  // Built-in samples hold no customer data and are recreated on the server, so they are free.
  if (request.isSample) return { allowed: true, branding: true, via: "sample" };

  const { limits, name } = PLANS[plan];
  const passFits = garments <= ORDER_PASS.garmentsPerOrder;
  const planFits =
    allows(limits, kind, format) &&
    garments <= limits.garmentsPerOrder &&
    request.ordersUsed < limits.ordersPerMonth;
  if (planFits) return { allowed: true, branding: limits.branding || request.hasPass, via: "plan" };
  if (request.hasPass && passFits && allows(ORDER_PASS, kind, format))
    return { allowed: true, branding: true, via: "pass" };

  const upgradeTo =
    PLAN_ORDER.slice(PLAN_ORDER.indexOf(plan) + 1).find((id) => {
      const next = PLANS[id].limits;
      return (
        allows(next, kind, format) &&
        garments <= next.garmentsPerOrder &&
        request.ordersUsed < next.ordersPerMonth
      );
    }) ?? null;
  const deny = (reason: DenyReason, message: string): Decision => ({
    allowed: false,
    reason,
    message,
    upgradeTo,
    passHelps: passFits && !request.hasPass,
  });
  const number = (value: number) => value.toLocaleString("en-US");

  if (garments > limits.garmentsPerOrder) {
    return deny(
      "garments",
      `This order has ${number(garments)} garments. ${name} exports orders of up to ${number(limits.garmentsPerOrder)}.`,
    );
  }
  if (!limits.formats.includes(format)) {
    return deny(
      "format",
      `${name} doesn't include ${format === "zip" ? "the ZIP of all documents" : `${format.toUpperCase()} exports`}.`,
    );
  }
  if (!allows(limits, kind, format)) {
    return deny(
      "document",
      `${name} doesn't include ${kind === "all" ? "this export" : DOC_INFO[kind].title.toLowerCase()}.`,
    );
  }
  return deny(
    "orders",
    `You've exported ${number(limits.ordersPerMonth)} orders this month, the most ${name} includes. The count resets on the 1st.`,
  );
}

/** Usage is counted per calendar month in UTC. */
export const usagePeriod = (now = new Date()): string => now.toISOString().slice(0, 7);
