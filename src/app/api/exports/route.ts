import { createHash } from "node:crypto";
import { join } from "node:path";
import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";
import { z } from "zod";
import { acceptedItems, sumQuantity } from "@/core/aggregate";
import { decideExport, usagePeriod } from "@/core/billing/entitlements";
import { PLANS } from "@/core/billing/plans";
import { checkLabelSettings } from "@/core/documents/labels";
import { exportDocument, exportZip } from "@/core/export";
import { loadFonts, type LoadedFonts } from "@/core/export/font";
import { reconcile } from "@/core/reconcile";
import { isGenuineSample } from "@/core/samples";
import {
  exportFormatSchema,
  exportKindSchema,
  orderSchema,
  renderOptionsSchema,
} from "@/core/schema";
import type { Order } from "@/core/types";
import { reviewOrder } from "@/core/validate/validate";
import { currentAccount, requireAccount } from "@/server/account";
import { HttpError, notFound, readJson, route, signedOut } from "@/server/http";
import { rateLimit, visitorKey } from "@/server/limits";
import { loadOrder } from "@/server/orders";
import { brandingFor } from "@/server/profiles";
import { adminClient } from "@/server/supabase";

export const maxDuration = 60;

let fonts: Promise<LoadedFonts> | null = null;
const getFonts = () => {
  const read = (name: string) =>
    readFile(join(process.cwd(), "public", "fonts", name)).then((file) => new Uint8Array(file));
  fonts ??= Promise.all([read("NotoSans-Regular.ttf"), read("NotoSans-Bold.ttf")])
    .then(([regular, bold]) => loadFonts({ regular, bold }))
    .catch((error: unknown) => {
      fonts = null;
      throw error;
    });
  return fonts;
};

const requestSchema = z.object({
  orderId: z.uuid().optional(),
  order: orderSchema.optional(),
  kind: exportKindSchema,
  format: exportFormatSchema,
  options: renderOptionsSchema,
});

export const POST = route("exports.create", async (request) => {
  const account = await currentAccount();
  const visitor = visitorKey(request);
  await rateLimit(`export:${account?.userId ?? visitor}`, account ? 60 : 20, 60);
  const body = await readJson(request, requestSchema);
  const { kind, format, options } = body;
  if ((kind === "all") !== (format === "zip"))
    throw new HttpError(400, "The request couldn't be read.");

  let order: Order;
  if (body.orderId) {
    if (!account) throw signedOut();
    const found = await loadOrder(account, body.orderId);
    if (!found) throw notFound("order");
    order = found.order;
  } else if (body.order) {
    order = body.order as Order;
    // Someone with an account exports the copy the server holds, so usage is counted once per order.
    if (account && !order.isSample)
      throw new HttpError(400, "Move this order to your account first, then export it.");
  } else throw new HttpError(400, "The request couldn't be read.");

  // The same checks as the screen, because a request can be made without the screen.
  const review = reviewOrder(order);
  if (
    kind !== "discrepancy" &&
    (review.errors.length + review.openWarnings.length > 0 ||
      !order.finalizedAt ||
      !reconcile(order).ok)
  ) {
    throw new HttpError(409, "Review and approve this order before exporting it.");
  }
  const labelProblem =
    kind === "labels" || kind === "all" ? checkLabelSettings(options.labels) : null;
  if (labelProblem) throw new HttpError(400, labelProblem);

  const garments = sumQuantity(acceptedItems(order));
  const isSample = !body.orderId && isGenuineSample(order);
  const plan = account?.plan ?? "free";
  // A visitor picks their own order IDs, so their usage follows the contents instead.
  const usageId = account ? order.id : contentId(order);
  const subject = account ? `workspace:${account.workspace.id}` : `visitor:${visitor}`;
  const ask = (ordersUsed: number) =>
    decideExport({
      plan,
      isSample,
      hasPass: account?.workspace.passes.includes(order.id) ?? false,
      garments,
      kind,
      format,
      ordersUsed,
    });
  const refuse = (decision: ReturnType<typeof decideExport>) => {
    if (decision.allowed) throw new Error("Export refused without a reason");
    const { message, reason, upgradeTo, passHelps } = decision;
    return new HttpError(402, message, "limit", { message, reason, upgradeTo, passHelps });
  };
  let decision = ask(0);
  if (!decision.allowed) throw refuse(decision);
  if (decision.via === "plan") {
    const limit = PLANS[plan].limits.ordersPerMonth;
    const { data: claimed, error } = await adminClient().rpc("claim_export", {
      p_subject: subject,
      p_period: usagePeriod(),
      p_order: usageId,
      p_limit: limit,
    });
    if (error) throw error;
    if (!claimed) {
      decision = ask(limit);
      if (!decision.allowed) throw refuse(decision);
    }
  }

  const branding =
    decision.branding && account
      ? await brandingFor(account.workspace.id, order.businessProfileId)
      : null;
  const render = { ...options, branding };
  const file =
    kind === "all"
      ? await exportZip(order, render, await getFonts())
      : await exportDocument(
          order,
          kind,
          format as Exclude<typeof format, "zip">,
          render,
          await getFonts(),
        );

  if (account && body.orderId) {
    const { error } = await adminClient().from("export_records").insert({
      workspace_id: account.workspace.id,
      order_id: order.id,
      created_by: account.userId,
      kind,
      format,
      options,
      garments,
    });
    if (error) throw error;
  }
  return new Response(streamOf(file.bytes), {
    headers: {
      "Content-Type": file.mime,
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      "X-Content-Type-Options": "nosniff",
    },
  });
});

/** The same for the same spreadsheet rows, whatever was corrected since. */
function contentId(order: Order): string {
  const rows = order.items.map((item) =>
    item.sourceRow === null
      ? ["", item.name, item.product, item.color, item.size]
      : [item.id, ...Object.entries(item.raw).flat()],
  );
  const hash = createHash("sha256").update(JSON.stringify(rows)).digest("hex");
  return [8, 12, 16, 20, 32]
    .map((end, index, ends) => hash.slice(ends[index - 1] ?? 0, end))
    .join("-");
}

/** Sent in pieces, because some hosts cap the size of a response that is sent all at once. */
function streamOf(bytes: Uint8Array): ReadableStream<Uint8Array> {
  let sent = 0;
  return new ReadableStream({
    pull(controller) {
      controller.enqueue(bytes.subarray(sent, sent + 262_144));
      sent += 262_144;
      if (sent >= bytes.length) controller.close();
    },
  });
}

export const GET = route("exports.list", async (request) => {
  const account = await requireAccount();
  const orderId = new URL(request.url).searchParams.get("orderId");
  if (orderId && !z.uuid().safeParse(orderId).success)
    throw new HttpError(400, "The request couldn't be read.");
  let query = adminClient()
    .from("export_records")
    .select("id, order_id, kind, format, options, garments, created_at, orders(name)")
    .eq("workspace_id", account.workspace.id);
  if (orderId) query = query.eq("order_id", orderId);
  const { data, error } = await query.order("created_at", { ascending: false }).limit(100);
  if (error) throw error;
  return NextResponse.json(
    data.map((row) => ({
      id: row.id,
      orderId: row.order_id,
      orderName: ([row.orders].flat()[0] as { name: string } | undefined)?.name ?? "",
      kind: row.kind,
      format: row.format,
      options: row.options,
      garments: row.garments,
      createdAt: row.created_at,
    })),
  );
});
