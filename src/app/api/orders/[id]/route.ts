import { NextResponse } from "next/server";
import { z } from "zod";
import { orderSchema } from "@/core/schema";
import { requireAccount } from "@/server/account";
import { notFound, readJson, route } from "@/server/http";
import { loadOrder } from "@/server/orders";
import { adminClient } from "@/server/supabase";

type Context = { params: Promise<{ id: string }> };

const orderId = async (context: Context): Promise<string> => {
  const parsed = z.uuid().safeParse((await context.params).id);
  if (!parsed.success) throw notFound("order");
  return parsed.data;
};

export const GET = route<Context>("orders.get", async (_request, context) => {
  const account = await requireAccount();
  const found = await loadOrder(account, await orderId(context));
  if (!found) throw notFound("order");
  return NextResponse.json(found);
});

const patchSchema = orderSchema
  .pick({ name: true, customer: true, orderDate: true, dueDate: true, status: true })
  .partial();

export const PATCH = route<Context>("orders.patch", async (request, context) => {
  const account = await requireAccount();
  const patch = await readJson(request, patchSchema);
  const { data, error } = await adminClient().rpc("patch_order", {
    p_user: account.userId,
    p_workspace: account.workspace.id,
    p_id: await orderId(context),
    p_patch: { ...patch, updatedAt: new Date().toISOString() },
  });
  if (error) throw error;
  if (!data) throw notFound("order");
  return NextResponse.json({ ok: true });
});

export const DELETE = route<Context>("orders.delete", async (_request, context) => {
  const account = await requireAccount();
  const { error } = await adminClient()
    .from("orders")
    .delete()
    .eq("id", await orderId(context))
    .eq("workspace_id", account.workspace.id);
  if (error) throw error;
  return NextResponse.json({ ok: true });
});
