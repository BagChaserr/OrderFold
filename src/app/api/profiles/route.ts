import { NextResponse } from "next/server";
import { profileSchema } from "@/core/schema";
import { requireAccount } from "@/server/account";
import { HttpError, notFound, queryId, readJson, route } from "@/server/http";
import { listProfiles } from "@/server/profiles";
import { adminClient } from "@/server/supabase";

export const GET = route("profiles.list", async () =>
  NextResponse.json(await listProfiles((await requireAccount()).workspace.id)),
);

export const POST = route("profiles.save", async (request) => {
  const account = await requireAccount();
  const profile = await readJson(request, profileSchema);
  const { error } = await adminClient().rpc("save_business_profile", {
    p_user: account.userId,
    p_workspace: account.workspace.id,
    p_id: profile.id,
    p_data: profile,
    p_limit: account.limits.businessProfiles,
  });
  if (error?.code === "OF003") {
    const message = "Your plan includes one business profile. Business includes 10.";
    throw new HttpError(402, message, "limit", {
      message,
      reason: "none",
      upgradeTo: account.plan === "business" ? null : "business",
      passHelps: false,
    });
  }
  if (error?.code === "OF001" || error?.code === "OF002") throw notFound("profile");
  if (error) throw error;
  return NextResponse.json({ ok: true });
});

export const DELETE = route("profiles.delete", async (request) => {
  const account = await requireAccount();
  const { error } = await adminClient()
    .from("business_profiles")
    .delete()
    .eq("id", queryId(request, "id"))
    .eq("workspace_id", account.workspace.id);
  if (error) throw error;
  return NextResponse.json({ ok: true });
});
