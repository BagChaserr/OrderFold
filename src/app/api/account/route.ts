import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { accountInfo, currentAccount, requireAccount } from "@/server/account";
import { billingReady, stripeClient } from "@/server/billing";
import { env } from "@/server/env";
import { HttpError, readJson, route } from "@/server/http";
import { rateLimit } from "@/server/limits";
import { adminClient, userClient } from "@/server/supabase";

export const GET = route("account.get", async () =>
  NextResponse.json(accountInfo(await currentAccount())),
);

const renameSchema = z.object({
  workspaceName: z.string().trim().min(1, "Type a workspace name").max(120),
});

export const PATCH = route("account.patch", async (request) => {
  const account = await requireAccount();
  if (account.workspace.role !== "owner")
    throw new HttpError(403, "Only the workspace owner can rename it.");
  const { workspaceName } = await readJson(request, renameSchema);
  const { error } = await adminClient()
    .from("workspaces")
    .update({ name: workspaceName })
    .eq("id", account.workspace.id);
  if (error) throw error;
  return NextResponse.json({ ok: true });
});

const deleteSchema = z.object({ email: z.string().max(320), password: z.string().max(200) });

/** Cancels billing first, then deletes the login. Workspaces the person owns go with it. */
export const DELETE = route("account.delete", async (request) => {
  const account = await requireAccount();
  await rateLimit(`delete:${account.userId}`, 5, 900);
  const { email, password } = await readJson(request, deleteSchema);
  if (email.trim().toLowerCase() !== account.email.toLowerCase())
    throw new HttpError(400, "That email doesn't match your account.");

  const { data, error: unknown } = await adminClient().auth.admin.getUserById(account.userId);
  // Without this answer there is no telling whether a password has to be checked.
  if (unknown) throw unknown;
  if (data.user.identities?.some((identity) => identity.provider === "email")) {
    const check = createClient(env.supabaseUrl, env.supabaseKey, {
      auth: { persistSession: false },
    });
    const { error } = await check.auth.signInWithPassword({ email: account.email, password });
    if (error) throw new HttpError(400, "That password isn't right.");
  }

  const { data: owned, error } = await adminClient()
    .from("workspaces")
    .select("id, subscriptions(stripe_customer_id, stripe_subscription_id)")
    .eq("owner_id", account.userId);
  if (error) throw error;
  for (const workspace of owned) {
    const billing = [workspace.subscriptions].flat()[0] as
      { stripe_customer_id: string; stripe_subscription_id: string | null } | undefined;
    if (!billing) continue;
    // Deleting the account while the card keeps being charged would be worse than failing here.
    if (!billingReady()) {
      if (!billing.stripe_subscription_id) continue;
      throw new HttpError(
        503,
        "Your subscription can't be cancelled right now, so your account wasn't deleted. Try again later or contact us.",
      );
    }
    try {
      // Deleting the customer ends every subscription and open checkout, known here or not.
      await stripeClient().customers.del(billing.stripe_customer_id);
    } catch (problem) {
      if ((problem as { code?: string }).code !== "resource_missing") throw problem;
    }
  }
  const { error: failed } = await adminClient().auth.admin.deleteUser(account.userId);
  if (failed) throw failed;
  await (await userClient()).auth.signOut({ scope: "local" }).catch(() => undefined);
  return NextResponse.json({ ok: true });
});
