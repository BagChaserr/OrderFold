import { describe, expect, it, vi } from "vitest";
import { decideExport, usagePeriod, type ExportRequest } from "@/core/billing/entitlements";
import { PLAN_ORDER, PLANS } from "@/core/billing/plans";
import { DOC_KINDS } from "@/core/documents/types";
import { addItem, editItems } from "@/core/order";
import { createSampleOrder, isGenuineSample, SAMPLES } from "@/core/samples";
import { orderSchema } from "@/core/schema";
import { safeNext } from "@/lib/next-path";

vi.mock("@/server/supabase", () => ({}));

const ask = (change: Partial<ExportRequest> = {}) =>
  decideExport({
    plan: "free",
    isSample: false,
    hasPass: false,
    garments: 10,
    kind: "purchasing",
    format: "pdf",
    ordersUsed: 0,
    ...change,
  });

describe("plan limits", () => {
  it("allows exactly what Free lists", () => {
    expect(ask()).toMatchObject({ allowed: true, branding: false });
    expect(ask({ garments: 15 }).allowed).toBe(true);
    expect(ask({ garments: 16 })).toMatchObject({
      allowed: false,
      reason: "garments",
      upgradeTo: "starter",
      passHelps: true,
    });
    expect(ask({ kind: "packing" })).toMatchObject({
      allowed: false,
      reason: "document",
      upgradeTo: "starter",
    });
    expect(ask({ kind: "labels" })).toMatchObject({ allowed: false, upgradeTo: "professional" });
    expect(ask({ format: "xlsx" })).toMatchObject({
      allowed: false,
      reason: "format",
      upgradeTo: "starter",
    });
    expect(ask({ kind: "all", format: "zip" })).toMatchObject({
      allowed: false,
      upgradeTo: "professional",
    });
    expect(ask({ ordersUsed: 5 })).toMatchObject({
      allowed: false,
      reason: "orders",
      upgradeTo: "starter",
    });
  });

  it("lets a one-time purchase unlock its order, up to its size", () => {
    expect(
      ask({ hasPass: true, kind: "all", format: "zip", garments: 1000, ordersUsed: 99 }),
    ).toMatchObject({ allowed: true, via: "pass", branding: true });
    expect(ask({ hasPass: true, garments: 1001 })).toMatchObject({
      allowed: false,
      upgradeTo: "business",
      passHelps: false,
    });
  });

  it("offers no upgrade when no plan is large enough", () => {
    expect(ask({ plan: "business", garments: 10_001 })).toMatchObject({
      allowed: false,
      upgradeTo: null,
      passHelps: false,
    });
  });

  it("never gives a higher plan less than a lower one", () => {
    for (let index = 1; index < PLAN_ORDER.length; index++) {
      const lower = PLANS[PLAN_ORDER[index - 1]!];
      const higher = PLANS[PLAN_ORDER[index]!];
      expect(higher.price).toBeGreaterThan(lower.price);
      for (const key of [
        "garmentsPerOrder",
        "ordersPerMonth",
        "savedOrders",
        "members",
        "businessProfiles",
      ] as const)
        expect(higher.limits[key]).toBeGreaterThanOrEqual(lower.limits[key]);
      expect(higher.limits.documents).toEqual(expect.arrayContaining(lower.limits.documents));
      expect(higher.limits.formats).toEqual(expect.arrayContaining(lower.limits.formats));
    }
    expect(PLANS.business.limits.documents).toEqual([...DOC_KINDS]);
  });

  it("counts months in UTC", () => {
    expect(usagePeriod(new Date("2027-01-01T01:00:00+05:00"))).toBe("2026-12");
  });
});

describe("workspaces", () => {
  it("ends a plan when Stripe gives up, and shared access with it", async () => {
    const { effectivePlan, openWorkspaces } = await import("@/server/account");
    expect(effectivePlan({ plan: "business", status: "active" })).toBe("business");
    expect(effectivePlan({ plan: "business", status: "past_due" })).toBe("business");
    for (const status of [
      "canceled",
      "unpaid",
      "incomplete",
      "incomplete_expired",
      "paused",
      "none",
    ])
      expect(effectivePlan({ plan: "business", status })).toBe("free");
    const own = { role: "owner", plan: "free", status: "none", id: "own" } as const;
    const team = { role: "member", plan: "business", status: "active", id: "team" } as const;
    expect(openWorkspaces([team, own])).toEqual([team, own]);
    expect(openWorkspaces([{ ...team, status: "canceled" }, own])).toEqual([own]);
  });
});

describe("sample orders", () => {
  it.each(SAMPLES)("$id is valid and recognized", (sample) => {
    const order = createSampleOrder(sample);
    expect(orderSchema.safeParse(order).success).toBe(true);
    expect(isGenuineSample(order)).toBe(true);
  });

  it("isn't a way to export real orders for free", () => {
    const order = createSampleOrder(SAMPLES[0]!);
    expect(isGenuineSample({ ...order, isSample: false })).toBe(false);
    expect(isGenuineSample({ ...order, sampleId: "nope" })).toBe(false);
    expect(
      isGenuineSample({
        ...order,
        items: order.items.map((item) => ({ ...item, name: "Real customer" })),
      }),
    ).toBe(false);
    expect(isGenuineSample({ ...order, items: [...order.items, ...order.items] })).toBe(false);
    // Keeping the sample's people while changing what they ordered doesn't work either.
    for (const patch of [
      { product: "Rain Jacket" },
      { color: "Burnt Umber" },
      { quantity: 900 },
      { raw: { product: "Something else" } },
    ])
      expect(
        isGenuineSample({ ...order, items: order.items.map((item) => ({ ...item, ...patch })) }),
      ).toBe(false);
  });

  it("allows corrections and a few added lines", () => {
    const order = createSampleOrder(SAMPLES[0]!);
    const { name, product, color } = order.items[0]!;
    const edited = editItems(order, [order.items[0]!.id], "size", "L", "user");
    expect(edited.ok && isGenuineSample(edited.order)).toBe(true);
    expect(isGenuineSample(addItem(order, { name, product, color, size: "M" }))).toBe(true);
  });
});

describe("safeNext", () => {
  const origin = "https://orderfold.test";
  it("keeps pages of this site and drops everything else", () => {
    expect(safeNext("/orders/1?a=b", origin)).toBe("/orders/1?a=b");
    expect(safeNext(`${origin}/invite`, origin)).toBe("/invite");
    for (const bad of [
      "https://evil.test",
      "//evil.test",
      "/\\evil.test",
      "javascript:alert(1)",
      "/auth/logout",
      "/.//evil.test",
      null,
      "",
    ])
      expect(safeNext(bad, origin)).toBe("/dashboard");
  });
});
