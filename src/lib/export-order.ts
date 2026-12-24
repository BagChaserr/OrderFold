import type { DocKind } from "@/core/documents/types";
import { exportName, MIME, type ExportFormat } from "@/core/export";
import { acceptedItems, sumQuantity } from "@/core/aggregate";
import type { BusinessProfile, Order } from "@/core/types";
import { trackOnce } from "./analytics";
import { renderExport } from "./engine";
import { api } from "./http";
import { IS_LOCAL } from "./mode";
import type { PrintPrefs } from "./prefs";
import type { Repository } from "./store";
import { downloadBytes } from "./utils";

/**
 * Local mode renders in the browser. In the cloud the server renders, because that is the only
 * place a plan limit can be enforced. The server doesn't keep the file.
 */
export async function exportOrder(input: {
  order: Order;
  kind: DocKind | "all";
  format: ExportFormat;
  options: PrintPrefs;
  branding: BusinessProfile | null;
  repository: Repository;
  signedIn: boolean;
}): Promise<void> {
  const { order, kind, format, options, branding, repository, signedIn } = input;
  const name = exportName(order, kind, format);
  if (IS_LOCAL) {
    const file = await renderExport({ order, kind, format, options: { ...options, branding } });
    downloadBytes(file.bytes as BlobPart, file.name, file.mime);
    await repository.addExport({
      id: crypto.randomUUID(),
      orderId: order.id,
      orderName: order.name,
      kind,
      format,
      options,
      garments: sumQuantity(acceptedItems(order)),
      createdAt: new Date().toISOString(),
    });
  } else {
    // A saved order is exported by ID, so the server uses the copy it holds.
    const body = signedIn && !order.isSample ? { orderId: order.id } : { order };
    const response = await api("/api/exports", { json: { ...body, kind, format, options } });
    downloadBytes(await response.blob(), name, MIME[format]);
  }
  trackOnce({ name: "first_export", format });
}
