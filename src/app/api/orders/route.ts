import { NextResponse } from "next/server";
import { z } from "zod";
import { orderSchema } from "@/core/schema";
import type { Order } from "@/core/types";
import { requireAccount } from "@/server/account";
import { readJson, route } from "@/server/http";
import { rateLimit } from "@/server/limits";
import { listOrders, saveOrder } from "@/server/orders";

export const GET = route("orders.list", async () =>
  NextResponse.json(await listOrders(await requireAccount())),
);

const saveSchema = z.object({ order: orderSchema, version: z.number().int().min(1).nullable() });

export const POST = route("orders.save", async (request) => {
  const account = await requireAccount();
  await rateLimit(`save:${account.userId}`, 120, 60);
  const { order, version } = await readJson(request, saveSchema);
  return NextResponse.json({ version: await saveOrder(account, order as Order, version) });
});
