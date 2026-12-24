import type { DocKind } from "../documents/types";
import type { ExportFormat } from "../export";

/**
 * Every price and limit lives in this file. The pricing page, the upgrade prompts and the server's
 * checks all read it. Stripe price IDs come from the environment (see .env.example).
 */
export type PlanId = "free" | "starter" | "professional" | "business";

export interface PlanLimits {
  /** Garments in one order that can be exported. Any size can be reviewed on screen. */
  garmentsPerOrder: number;
  /** Different orders exported per calendar month (UTC). Exporting one again is free. */
  ordersPerMonth: number;
  savedOrders: number;
  members: number;
  businessProfiles: number;
  documents: DocKind[];
  formats: ExportFormat[];
  branding: boolean;
  templates: boolean;
  bulkActions: boolean;
}

export interface Plan {
  id: PlanId;
  name: string;
  /** US cents per month. Must match the Stripe price. */
  price: number;
  tagline: string;
  /** Shown on the pricing page. List only what the app does today. */
  highlights: string[];
  limits: PlanLimits;
}

const EVERY_DOCUMENT: DocKind[] = [
  "summary",
  "purchasing",
  "production",
  "packing",
  "labels",
  "personalization",
  "discrepancy",
];
const EVERY_FORMAT: ExportFormat[] = ["pdf", "xlsx", "csv", "html", "zip"];

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: "free",
    name: "Free",
    price: 0,
    tagline: "Try it on a small order",
    highlights: [
      "Up to 15 garments per order",
      "5 orders exported per month",
      "Purchasing list and production worksheet",
      "PDF exports",
      "3 saved orders",
      "Every sample order",
    ],
    limits: {
      garmentsPerOrder: 15,
      ordersPerMonth: 5,
      savedOrders: 3,
      members: 1,
      businessProfiles: 1,
      documents: ["summary", "purchasing", "production", "discrepancy"],
      formats: ["pdf"],
      branding: false,
      templates: false,
      bulkActions: false,
    },
  },
  starter: {
    id: "starter",
    name: "Starter",
    price: 900,
    tagline: "For a few small orders a month",
    highlights: [
      "Up to 100 garments per order",
      "10 orders exported per month",
      "Packing slips",
      "PDF, Excel and CSV exports",
      "50 saved orders",
    ],
    limits: {
      garmentsPerOrder: 100,
      ordersPerMonth: 10,
      savedOrders: 50,
      members: 1,
      businessProfiles: 1,
      documents: ["summary", "purchasing", "production", "packing", "discrepancy"],
      formats: ["pdf", "xlsx", "csv"],
      branding: false,
      templates: false,
      bulkActions: false,
    },
  },
  professional: {
    id: "professional",
    name: "Professional",
    price: 1900,
    tagline: "For shops that ship every week",
    highlights: [
      "Up to 1,000 garments per order",
      "100 orders exported per month",
      "Bag labels and personalization lists",
      "Your logo and details on documents",
      "Saved import templates",
      "Every format, plus one ZIP with everything",
      "1,000 saved orders",
    ],
    limits: {
      garmentsPerOrder: 1_000,
      ordersPerMonth: 100,
      savedOrders: 1_000,
      members: 1,
      businessProfiles: 1,
      documents: EVERY_DOCUMENT,
      formats: EVERY_FORMAT,
      branding: true,
      templates: true,
      bulkActions: false,
    },
  },
  business: {
    id: "business",
    name: "Business",
    price: 3900,
    tagline: "For teams and larger runs",
    highlights: [
      "Up to 10,000 garments per order",
      "500 orders exported per month",
      "Up to 10 team members",
      "Up to 10 business profiles",
      "Bulk order actions",
      "Everything in Professional",
      "10,000 saved orders",
    ],
    limits: {
      garmentsPerOrder: 10_000,
      ordersPerMonth: 500,
      savedOrders: 10_000,
      members: 10,
      businessProfiles: 10,
      documents: EVERY_DOCUMENT,
      formats: EVERY_FORMAT,
      branding: true,
      templates: true,
      bulkActions: true,
    },
  },
};

export const PLAN_ORDER: PlanId[] = ["free", "starter", "professional", "business"];

/** Unlocks Professional exports for one saved order, with no subscription. */
export const ORDER_PASS = {
  price: 499,
  garmentsPerOrder: 1_000,
  documents: EVERY_DOCUMENT,
  formats: EVERY_FORMAT,
  highlights: [
    "Every document and format for one order",
    "Up to 1,000 garments",
    "Your logo and details on documents",
    "No subscription",
  ],
};

export const formatPrice = (cents: number): string =>
  cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`;
