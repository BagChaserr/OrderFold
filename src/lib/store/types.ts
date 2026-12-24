import type { RenderOptions, DocKind } from "@/core/documents/types";
import type { ExportFormat } from "@/core/export";
import { acceptedItems, sumQuantity } from "@/core/aggregate";
import { reviewOrder } from "@/core/validate/validate";
import type { ImportTemplate } from "@/core/schema";
import type { BusinessProfile, Order, OrderStatus } from "@/core/types";

export interface OrderListItem {
  id: string;
  name: string;
  customer: string;
  status: OrderStatus;
  orderDate: string;
  dueDate: string;
  garments: number;
  openIssues: number;
  isSample: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExportRecord {
  id: string;
  orderId: string;
  orderName: string;
  kind: DocKind | "all";
  format: ExportFormat;
  options: Omit<RenderOptions, "branding" | "limit">;
  garments: number;
  createdAt: string;
}

export type OrderPatch = Partial<
  Pick<Order, "name" | "customer" | "orderDate" | "dueDate" | "status">
>;

/** Where orders live. The browser and the server each implement it. */
export interface Repository {
  listOrders(): Promise<OrderListItem[]>;
  getOrder(id: string): Promise<Order | null>;
  saveOrder(order: Order): Promise<void>;
  patchOrder(id: string, patch: OrderPatch): Promise<void>;
  deleteOrder(id: string): Promise<void>;
  listTemplates(): Promise<ImportTemplate[]>;
  saveTemplate(template: ImportTemplate): Promise<void>;
  deleteTemplate(id: string): Promise<void>;
  listProfiles(): Promise<BusinessProfile[]>;
  saveProfile(profile: BusinessProfile): Promise<void>;
  deleteProfile(id: string): Promise<void>;
  listExports(orderId?: string): Promise<ExportRecord[]>;
  addExport(record: ExportRecord): Promise<void>;
}

/** An expected failure with a message written for the user. */
export class StoreError extends Error {
  constructor(
    message: string,
    readonly code:
      "limit" | "signed-out" | "conflict" | "not-found" | "offline" | "other" = "other",
  ) {
    super(message);
    this.name = "StoreError";
  }
}

export function summarizeOrder(order: Order): OrderListItem {
  const review = reviewOrder(order);
  return {
    id: order.id,
    name: order.name,
    customer: order.customer,
    status: order.status,
    orderDate: order.orderDate,
    dueDate: order.dueDate,
    garments: sumQuantity(acceptedItems(order)),
    openIssues: review.errors.length + review.openWarnings.length,
    isSample: order.isSample,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}
