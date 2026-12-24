import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAccount } from "@/server/account";
import { HttpError, readJson, route } from "@/server/http";
import { rateLimit } from "@/server/limits";
import { adminClient } from "@/server/supabase";

export const POST = route("team.accept", async (request) => {
  const account = await requireAccount();
  await rateLimit(`accept:${account.userId}`, 10, 600);
  const { token } = await readJson(request, z.object({ token: z.string().min(20).max(100) }));
  const { data, error } = await adminClient().rpc("accept_invitation", {
    p_user: account.userId,
    p_token_hash: createHash("sha256").update(token).digest("hex"),
  });
  if (error) throw error;
  if (!data)
    throw new HttpError(
      400,
      "This invite was already used, cancelled or has expired. Ask for a new link.",
    );
  return NextResponse.json({ ok: true });
});
