import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAccount } from "@/server/account";
import { HttpError, queryId, readJson, route } from "@/server/http";
import { rateLimit } from "@/server/limits";
import { adminClient } from "@/server/supabase";

export const GET = route("team.list", async () => {
  const { workspace } = await requireAccount();
  const [members, invitations] = await Promise.all([
    adminClient().rpc("team_members", { p_workspace: workspace.id }),
    adminClient()
      .from("workspace_invitations")
      .select("id, created_at, expires_at")
      .eq("workspace_id", workspace.id)
      .gt("expires_at", new Date().toISOString())
      .order("created_at"),
  ]);
  if (members.error) throw members.error;
  if (invitations.error) throw invitations.error;
  return NextResponse.json({
    members: (members.data as { user_id: string; email: string; role: string }[]).map((row) => ({
      userId: row.user_id,
      email: row.email,
      role: row.role,
    })),
    invitations: invitations.data.map((row) => ({
      id: row.id,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
    })),
  });
});

export const POST = route("team.invite", async (request) => {
  const account = await requireAccount();
  await readJson(request, z.object({}));
  await rateLimit(`invite:${account.userId}`, 20, 3600);
  if (account.limits.members === 1) {
    const message = "Working with a team comes with Business.";
    throw new HttpError(402, message, "limit", {
      message,
      reason: "none",
      upgradeTo: "business",
      passHelps: false,
    });
  }
  const token = randomBytes(32).toString("base64url");
  const { error } = await adminClient().rpc("create_invitation", {
    p_user: account.userId,
    p_workspace: account.workspace.id,
    p_token_hash: createHash("sha256").update(token).digest("hex"),
    p_limit: account.limits.members,
  });
  if (error?.code === "OF001")
    throw new HttpError(403, "Only the workspace owner can invite people.");
  if (error?.code === "OF003")
    throw new HttpError(
      400,
      `Your plan includes ${account.limits.members} people, counting unused invites.`,
    );
  if (error) throw error;
  return NextResponse.json({ token });
});

export const DELETE = route("team.remove", async (request) => {
  const account = await requireAccount();
  const { workspace, userId } = account;
  if (new URL(request.url).searchParams.has("invitation")) {
    if (workspace.role !== "owner")
      throw new HttpError(403, "Only the workspace owner can cancel invites.");
    const { error } = await adminClient()
      .from("workspace_invitations")
      .delete()
      .eq("id", queryId(request, "invitation"))
      .eq("workspace_id", workspace.id);
    if (error) throw error;
  } else {
    const member = queryId(request, "member");
    if (workspace.role !== "owner" && member !== userId)
      throw new HttpError(403, "Only the workspace owner can remove people.");
    // The owner can't be removed. They can delete their account instead.
    const { error } = await adminClient()
      .from("workspace_members")
      .delete()
      .eq("workspace_id", workspace.id)
      .eq("user_id", member)
      .eq("role", "member");
    if (error) throw error;
  }
  return NextResponse.json({ ok: true });
});
