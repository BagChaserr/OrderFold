import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAccount } from "@/server/account";
import { notFound, readJson, route } from "@/server/http";
import { adminClient } from "@/server/supabase";

/** Switches between the person's own workspace and the teams they joined. */
export const PUT = route("account.workspace", async (request) => {
  const account = await requireAccount();
  const { id } = await readJson(request, z.object({ id: z.uuid() }));
  if (!account.workspaces.some((workspace) => workspace.id === id)) throw notFound("workspace");
  const { error } = await adminClient()
    .from("profiles")
    .update({ active_workspace_id: id })
    .eq("id", account.userId);
  if (error) throw error;
  return NextResponse.json({ ok: true });
});
