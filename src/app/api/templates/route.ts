import { NextResponse } from "next/server";
import { templateSchema } from "@/core/schema";
import { requireAccount } from "@/server/account";
import { HttpError, notFound, queryId, readJson, route } from "@/server/http";
import { adminClient } from "@/server/supabase";

const MAX_TEMPLATES = 200;

export const GET = route("templates.list", async () => {
  const account = await requireAccount();
  const { data, error } = await adminClient()
    .from("import_templates")
    .select("data, updated_at")
    .eq("workspace_id", account.workspace.id)
    .order("name")
    .limit(MAX_TEMPLATES);
  if (error) throw error;
  return NextResponse.json(data.map((row) => ({ ...row.data, updatedAt: row.updated_at })));
});

export const POST = route("templates.save", async (request) => {
  const account = await requireAccount();
  if (!account.limits.templates) {
    const message = "Saved import templates come with Professional.";
    throw new HttpError(402, message, "limit", {
      message,
      reason: "none",
      upgradeTo: "professional",
      passHelps: false,
    });
  }
  const template = await readJson(request, templateSchema);
  const table = adminClient().from("import_templates");
  const { data: existing, error: failed } = await table
    .select("workspace_id")
    .eq("id", template.id)
    .maybeSingle();
  if (failed) throw failed;
  if (existing && existing.workspace_id !== account.workspace.id) throw notFound("template");
  if (!existing) {
    const { count } = await adminClient()
      .from("import_templates")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", account.workspace.id);
    if ((count ?? 0) >= MAX_TEMPLATES)
      throw new HttpError(
        400,
        `You can keep ${MAX_TEMPLATES} templates. Delete one you don't need first.`,
      );
  }
  const row = { name: template.name, data: template, updated_at: new Date().toISOString() };
  const { error } = existing
    ? await adminClient()
        .from("import_templates")
        .update(row)
        .eq("id", template.id)
        .eq("workspace_id", account.workspace.id)
    : await adminClient()
        .from("import_templates")
        .insert({ id: template.id, workspace_id: account.workspace.id, ...row });
  if (error) throw error;
  return NextResponse.json({ ok: true });
});

export const DELETE = route("templates.delete", async (request) => {
  const account = await requireAccount();
  const { error } = await adminClient()
    .from("import_templates")
    .delete()
    .eq("id", queryId(request, "id"))
    .eq("workspace_id", account.workspace.id);
  if (error) throw error;
  return NextResponse.json({ ok: true });
});
