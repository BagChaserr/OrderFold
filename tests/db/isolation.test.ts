import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, options);
const anonymous = createClient(url, publishable, options);

interface User {
  id: string;
  workspace: string;
  client: SupabaseClient;
}

async function makeUser(name: string): Promise<User> {
  const email = `${name}-${randomUUID()}@example.com`;
  const password = randomUUID();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { business_name: `${name} shop` },
  });
  if (error) throw error;
  const client = createClient(url, publishable, options);
  await client.auth.signInWithPassword({ email, password });
  const { data: profile } = await admin
    .from("profiles")
    .select("active_workspace_id")
    .eq("id", data.user.id)
    .single();
  return { id: data.user.id, workspace: profile!.active_workspace_id, client };
}

const doc = (id: string, name = "Order") => ({
  id,
  name,
  customer: "Secret customer",
  status: "draft",
  orderDate: "2026-12-24",
  dueDate: "",
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
});
const item = (id: string, quantity = 1) => ({
  id,
  product: "Tee",
  color: "Navy",
  size: "L",
  quantity,
  excluded: false,
  name: "Ana",
});

const save = (user: User, id: string, extra: Record<string, unknown> = {}) =>
  admin.rpc("save_order", {
    p_user: user.id,
    p_workspace: user.workspace,
    p_order: doc(id),
    p_items: [item("a"), item("b", 2)],
    p_garments: 3,
    p_open_issues: 0,
    p_limit: 3,
    p_version: null,
    ...extra,
  });

const TABLES = [
  "profiles",
  "workspaces",
  "workspace_members",
  "orders",
  "order_items",
  "import_templates",
  "business_profiles",
  "export_records",
  "subscriptions",
  "order_passes",
];
const PRIVATE_TABLES = ["workspace_invitations", "export_usage", "stripe_events", "rate_limits"];

let ana: User;
let ben: User;
const orderId = randomUUID();

beforeAll(async () => {
  [ana, ben] = await Promise.all([makeUser("ana"), makeUser("ben")]);
  const results = await Promise.all([
    save(ana, orderId),
    admin
      .from("import_templates")
      .insert({ id: randomUUID(), workspace_id: ana.workspace, name: "T", data: {} }),
    admin
      .from("business_profiles")
      .insert({ id: randomUUID(), workspace_id: ana.workspace, name: "B", data: {} }),
    admin.from("subscriptions").insert({
      workspace_id: ana.workspace,
      stripe_customer_id: `cus_${randomUUID()}`,
      plan: "business",
      status: "active",
    }),
    admin
      .from("order_passes")
      .insert({ order_id: orderId, workspace_id: ana.workspace, stripe_session_id: randomUUID() }),
  ]);
  for (const { error } of results) if (error) throw error;
  const { error } = await admin.from("export_records").insert({
    workspace_id: ana.workspace,
    order_id: orderId,
    kind: "purchasing",
    format: "pdf",
    options: {},
    garments: 3,
  });
  if (error) throw error;
});

afterAll(async () => {
  await Promise.all([ana, ben].map((user) => admin.auth.admin.deleteUser(user.id)));
});

const columns = (table: string) =>
  table === "subscriptions"
    ? "workspace_id, plan"
    : table === "order_passes"
      ? "order_id, workspace_id"
      : "*";

describe("reading", () => {
  it.each(TABLES)(
    "%s shows a member their rows, and shows nothing to anyone else",
    async (table) => {
      const own = await ana.client.from(table).select(columns(table));
      expect(own.error).toBeNull();
      expect(own.data!.length).toBeGreaterThan(0);
      const other = await ben.client.from(table).select(columns(table));
      const leaked = JSON.stringify(other.data ?? []);
      expect(leaked).not.toContain(ana.workspace);
      expect(leaked).not.toContain(ana.id);
      expect((await anonymous.from(table).select(columns(table))).error?.code).toBe("42501");
    },
  );

  it.each(PRIVATE_TABLES)("%s is closed to every browser", async (table) => {
    expect((await ana.client.from(table).select("*")).error?.code).toBe("42501");
    expect((await anonymous.from(table).select("*")).error?.code).toBe("42501");
  });

  it("never shows Stripe IDs to a browser", async () => {
    expect((await ana.client.from("subscriptions").select("stripe_customer_id")).error?.code).toBe(
      "42501",
    );
    expect((await ana.client.from("order_passes").select("stripe_session_id")).error?.code).toBe(
      "42501",
    );
  });
});

describe("writing", () => {
  it.each([...TABLES, ...PRIVATE_TABLES])(
    "%s can't be changed from a browser, even by its owner",
    async (table) => {
      for (const client of [ana.client, ben.client, anonymous]) {
        expect((await client.from(table).insert({})).error?.code).toBe("42501");
        expect(
          (await client.from(table).delete().not("created_at", "is", null)).error,
        ).not.toBeNull();
      }
    },
  );

  it("can't raise its own plan", async () => {
    const { error } = await ben.client
      .from("subscriptions")
      .upsert({ workspace_id: ben.workspace, plan: "business", status: "active" });
    expect(error?.code).toBe("42501");
  });

  it("can't call server functions from a browser", async () => {
    const calls = [
      ben.client.rpc("save_order", {
        p_user: ana.id,
        p_workspace: ana.workspace,
        p_order: doc(randomUUID()),
        p_items: [],
        p_garments: 0,
        p_open_issues: 0,
        p_limit: 100,
        p_version: null,
      }),
      ben.client.rpc("load_order", { p_workspace: ana.workspace, p_id: orderId }),
      ben.client.rpc("account_context", { p_user: ana.id, p_period: "2026-12" }),
      ben.client.rpc("team_members", { p_workspace: ana.workspace }),
      ben.client.rpc("accept_invitation", { p_user: ben.id, p_token_hash: "x" }),
      anonymous.rpc("claim_export", {
        p_subject: "x",
        p_period: "2026-12",
        p_order: randomUUID(),
        p_limit: 1,
      }),
    ];
    for (const { error } of await Promise.all(calls)) expect(error?.code).toBe("42501");
  });
});

describe("saving orders", () => {
  it("refuses people outside the workspace and orders from another one", async () => {
    expect((await save(ben, randomUUID(), { p_workspace: ana.workspace })).error?.code).toBe(
      "OF001",
    );
    expect((await save(ben, orderId)).error?.code).toBe("OF002");
  });

  it("keeps items in step, and refuses to overwrite a newer version", async () => {
    const id = randomUUID();
    expect((await save(ben, id)).data).toBe(1);
    const changed = await save(ben, id, { p_items: [item("b", 5), item("c")], p_version: 1 });
    expect(changed.data).toBe(2);
    const { data } = await admin.rpc("load_order", { p_workspace: ben.workspace, p_id: id });
    expect(data.version).toBe(2);
    expect(
      data.order.items.map((entry: { id: string; quantity: number }) => [entry.id, entry.quantity]),
    ).toEqual([
      ["b", 5],
      ["c", 1],
    ]);
    expect((await save(ben, id, { p_version: 1 })).error?.code).toBe("OF004");
    expect(
      (await admin.rpc("load_order", { p_workspace: ana.workspace, p_id: id })).data,
    ).toBeNull();
    await admin.from("orders").delete().eq("id", id);
  });

  it("never passes the saved order limit, even with saves at the same moment", async () => {
    const results = await Promise.all(Array.from({ length: 8 }, () => save(ben, randomUUID())));
    expect(results.filter((result) => !result.error)).toHaveLength(3);
    expect(results.filter((result) => result.error?.code === "OF003")).toHaveLength(5);
    await admin.from("orders").delete().eq("workspace_id", ben.workspace);
  });
});

describe("usage", () => {
  const claim = (subject: string, order: string) =>
    admin.rpc("claim_export", {
      p_subject: subject,
      p_period: "2026-12",
      p_order: order,
      p_limit: 5,
    });

  it("counts an order once, and stops at the limit under load", async () => {
    const subject = `workspace:${randomUUID()}`;
    const first = randomUUID();
    const claims = await Promise.all(
      [first, first, ...Array.from({ length: 10 }, () => randomUUID())].map((order) =>
        claim(subject, order),
      ),
    );
    expect(claims.filter((result) => result.data === true).length).toBeGreaterThanOrEqual(5);
    const { count } = await admin
      .from("export_usage")
      .select("*", { count: "exact", head: true })
      .eq("subject", subject);
    expect(count).toBe(5);
    const { data } = await admin
      .from("export_usage")
      .select("order_id")
      .eq("subject", subject)
      .limit(1)
      .single();
    expect((await claim(subject, data!.order_id)).data).toBe(true);
    expect((await claim(subject, randomUUID())).data).toBe(false);
  });

  it("limits repeated requests and starts over after the window", async () => {
    const key = randomUUID();
    const hit = (seconds: number) =>
      admin.rpc("hit_rate_limit", { p_key: key, p_limit: 2, p_seconds: seconds });
    expect((await hit(60)).data).toBe(true);
    expect((await hit(60)).data).toBe(true);
    expect((await hit(60)).data).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    expect((await hit(1)).data).toBe(true);
  });
});

describe("teams and deletion", () => {
  it("lets an invitation work once, for one person", async () => {
    const hash = randomUUID();
    const invite = (user: User) =>
      admin.rpc("create_invitation", {
        p_user: user.id,
        p_workspace: ana.workspace,
        p_token_hash: hash,
        p_limit: 10,
      });
    expect((await invite(ben)).error?.code).toBe("OF001");
    expect((await invite(ana)).error).toBeNull();
    const accept = () => admin.rpc("accept_invitation", { p_user: ben.id, p_token_hash: hash });
    const [one, two] = await Promise.all([accept(), accept()]);
    expect([one.data, two.data].filter(Boolean)).toEqual([ana.workspace]);

    expect((await ben.client.from("orders").select("id").eq("id", orderId)).data).toHaveLength(1);
    await admin
      .from("workspace_members")
      .delete()
      .eq("workspace_id", ana.workspace)
      .eq("user_id", ben.id);
    expect((await ben.client.from("orders").select("id").eq("id", orderId)).data).toHaveLength(0);
  });

  it("refuses an expired invitation", async () => {
    const hash = randomUUID();
    await admin.from("workspace_invitations").insert({
      workspace_id: ana.workspace,
      token_hash: hash,
      expires_at: new Date(Date.now() - 1000).toISOString(),
    });
    expect(
      (await admin.rpc("accept_invitation", { p_user: ben.id, p_token_hash: hash })).data,
    ).toBeNull();
  });

  it("removes everything a person owned when their account is deleted", async () => {
    const eve = await makeUser("eve");
    const id = randomUUID();
    await save(eve, id);
    await admin.auth.admin.deleteUser(eve.id);
    for (const [table, column] of [
      ["orders", "workspace_id"],
      ["order_items", "workspace_id"],
      ["workspaces", "id"],
      ["workspace_members", "workspace_id"],
    ] as const) {
      const { count } = await admin
        .from(table)
        .select("*", { count: "exact", head: true })
        .eq(column, eve.workspace);
      expect(count).toBe(0);
    }
  });
});
