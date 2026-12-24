import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import Stripe from "stripe";
import { download, MESSY_CSV, uploadCsv } from "../helpers";

const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";
const STRIPE = "http://localhost:3299";
const PASSWORD = "correct horse battery";

async function emailLink(address: string, subject: RegExp): Promise<string> {
  let link: string | undefined;
  await expect
    .poll(async () => {
      const found = (await (
        await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${address}"`)}`)
      ).json()) as { messages: { ID: string; Subject: string }[] };
      const message = found.messages.find((entry) => subject.test(entry.Subject));
      if (!message) return undefined;
      const body = (await (await fetch(`${MAILPIT}/api/v1/message/${message.ID}`)).json()) as {
        HTML: string;
      };
      link = body.HTML.match(/href="([^"]+)"/)?.[1]?.replaceAll("&amp;", "&");
      return link;
    })
    .toBeTruthy();
  // The local Supabase stack has one site address. The path is what matters.
  const url = new URL(link!);
  return `${url.pathname}${url.search}`;
}

async function signUp(page: Page, next = ""): Promise<string> {
  const address = `shop-${randomUUID().slice(0, 8)}@example.com`;
  await page.goto(`/signup${next ? `?next=${next}` : ""}`);
  await page.getByLabel("Business name").fill("Inkwell Tees");
  await page.getByLabel("Email").fill(address);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.goto(await emailLink(address, /confirm/i));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await page.waitForURL(next ? `**${next}` : "**/dashboard");
  return address;
}

const call = (page: Page, path: string, init: { method?: string; json?: unknown } = {}) =>
  page.evaluate(
    async ([target, options]) => {
      const response = await fetch(target, {
        method: options.method ?? (options.json ? "POST" : "GET"),
        headers: { "X-Requested-With": "orderfold", "Content-Type": "application/json" },
        body: options.json ? JSON.stringify(options.json) : undefined,
      });
      return {
        status: response.status,
        body: (await response.json().catch(() => null)) as Record<string, never> | null,
      };
    },
    [path, init] as const,
  );

const SMALL = "Name,Product,Color,Size,Qty\nAna,Tee,Navy,L,2\nBen,Tee,Navy,M,1\n";

async function makeOrder(page: Page, csv = SMALL, name = "Team tees"): Promise<string> {
  await uploadCsv(page, csv);
  await page.getByLabel("Order name").fill(name);
  await page.getByRole("button", { name: "Check this order" }).click();
  await page.waitForURL(/\/orders\/[0-9a-f-]{36}$/);
  return page.url().split("/").at(-1)!;
}

async function subscribe(page: Page, plan: string) {
  await page.goto("/settings/billing");
  await page.getByRole("button", { name: `Upgrade to ${plan}` }).click();
  await expect(page.getByText(`You're on ${plan}`)).toBeVisible({ timeout: 15_000 });
}

test("a visitor's order moves into a new account, and survives on another device", async ({
  page,
  browser,
}) => {
  const id = await makeOrder(page);
  await expect(page.getByText("This order is ready")).toBeVisible();
  const address = await signUp(page);
  await page.getByRole("button", { name: "Move to my account" }).click();
  await expect(page.getByText("1 order moved to your account")).toBeVisible();
  await expect(page.getByRole("link", { name: "Team tees" }).first()).toBeVisible();

  const other = await browser.newContext();
  const second = await other.newPage();
  await second.goto("/login");
  await second.getByLabel("Email").fill(address);
  await second.getByLabel("Password").fill("wrong password");
  await second.getByRole("button", { name: "Log in" }).click();
  await expect(second.getByText("That email and password don't match")).toBeVisible();
  await second.getByLabel("Password").fill(PASSWORD);
  await second.getByRole("button", { name: "Log in" }).click();
  await second.waitForURL("**/dashboard");
  await second.goto(`/orders/${id}`);
  await expect(second.getByLabel("Size, row 2")).toHaveValue("L");

  // Two devices can't overwrite each other.
  await page.goto(`/orders/${id}`);
  await page.getByLabel("Qty, row 2").fill("4");
  await page.getByLabel("Qty, row 2").press("Enter");
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.waitForTimeout(1200);
  await second.getByLabel("Qty, row 2").fill("9");
  await second.getByLabel("Qty, row 2").press("Enter");
  await expect(second.getByText("changed in another tab or by a teammate")).toBeVisible();
  await other.close();
});

test("Free limits hold on the server, and Stripe checkout lifts them", async ({ page }) => {
  await signUp(page);
  const id = await makeOrder(page);
  await page.getByRole("link", { name: "Approve and see documents" }).click();
  await page.getByRole("link", { name: "Packing slips" }).click();
  await expect(page.getByText("Free doesn't include packing slips.")).toBeVisible();
  await page.getByRole("link", { name: "Purchasing", exact: true }).click();
  await page.getByRole("button", { name: "Export" }).click();
  const pdf = await download(page, () => page.getByRole("button", { name: "Download" }).click());
  expect(pdf.bytes.subarray(0, 5).toString()).toBe("%PDF-");

  // The same refusal comes back when the screen is skipped.
  const options = await page.evaluate(
    () => JSON.parse(localStorage.getItem("orderfold:print") ?? "null") as unknown,
  );
  const base = {
    paper: "letter",
    blackAndWhite: false,
    purchasingView: "matrix",
    slipsPerPage: "one",
    labels: {
      format: "avery-5163",
      startAt: 1,
      offsetX: 0,
      offsetY: 0,
      showQr: true,
      showItems: true,
      custom: {
        width: 4,
        height: 2,
        columns: 2,
        rows: 5,
        marginTop: 0.5,
        marginLeft: 0.15,
        gapX: 0.2,
        gapY: 0,
      },
    },
    ...(options as object | null),
  };
  const refused = await call(page, "/api/exports", {
    json: { orderId: id, kind: "packing", format: "pdf", options: base },
  });
  expect(refused.status).toBe(402);
  expect(refused.body).toMatchObject({ upgrade: { upgradeTo: "starter", passHelps: true } });
  // Calling a real order a sample doesn't help.
  const { order } = (await call(page, `/api/orders/${id}`)).body as unknown as { order: object };
  const faked = await call(page, "/api/exports", {
    json: {
      order: { ...order, isSample: true, sampleId: "corporate" },
      kind: "packing",
      format: "pdf",
      options: base,
    },
  });
  expect(faked.status).toBe(402);

  await subscribe(page, "Professional");
  await page.goto(`/orders/${id}/packing`);
  await page.getByRole("button", { name: "Export" }).click();
  const slips = await download(page, () => page.getByRole("button", { name: "Download" }).click());
  expect(slips.name).toContain("packing");
  await page.goto("/settings/billing");
  await expect(page.getByText("1 of 100")).toBeVisible();
});

test("a one-time purchase unlocks one order", async ({ page }) => {
  await signUp(page);
  const id = await makeOrder(page);
  await page.getByRole("link", { name: "Approve and see documents" }).click();
  await page.goto(`/orders/${id}/labels`);
  await page.getByRole("button", { name: /Unlock this order for \$4\.99/ }).click();
  await expect(page.getByText("This order is unlocked")).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "Export" }).click();
  await page.getByLabel("Document", { exact: true }).selectOption("all");
  const zip = await download(page, () => page.getByRole("button", { name: "Download" }).click());
  expect(zip.name).toMatch(/\.zip$/);
});

test("webhooks need a valid signature, run once, and follow cancellations", async ({
  page,
  request,
}) => {
  await signUp(page);
  const forged = await request.post("/api/billing/webhook", {
    headers: { "stripe-signature": "t=1,v1=bad" },
    data: "{}",
  });
  expect(forged.status()).toBe(400);
  const payload = JSON.stringify({
    id: "evt_old",
    object: "event",
    type: "customer.subscription.updated",
    data: { object: {} },
  });
  const late = new Stripe("sk_test_x").webhooks.generateTestHeaderString({
    payload,
    secret: "wrong secret",
  });
  expect(
    (
      await request.post("/api/billing/webhook", {
        headers: { "stripe-signature": late },
        data: payload,
      })
    ).status(),
  ).toBe(400);

  await subscribe(page, "Starter");
  const again = await call(page, "/api/billing/checkout", { json: { plan: "business" } });
  expect(again.status).toBe(409);

  const portal = await call(page, "/api/billing/portal", { json: {} });
  expect(portal.status).toBe(200);
  const ask = () => call(page, "/api/billing/checkout", { json: { plan: "starter" } });
  const customer = await page.evaluate(
    async () => (await (await fetch("/api/account")).json()) as { workspace: { id: string } },
  );
  const change = (body: object) =>
    request.post(`${STRIPE}/test/subscription`, {
      data: { workspace: customer.workspace.id, ...body },
    });
  const eventId = `evt_${randomUUID()}`;
  const upgraded = await (
    await change({
      change: { price: "price_business" },
      event: "customer.subscription.updated",
      eventId,
    })
  ).json();
  expect(upgraded).toMatchObject({ status: 200, body: { result: "handled" } });
  expect((await call(page, "/api/account")).body).toMatchObject({ plan: "business" });
  const repeated = await (
    await change({ change: {}, event: "customer.subscription.updated", eventId })
  ).json();
  expect(repeated.body).toEqual({ result: "duplicate" });

  await change({ change: { status: "past_due" }, event: "customer.subscription.updated" });
  await page.goto("/settings/billing");
  await expect(page.getByText("Payment failed")).toBeVisible();
  // On hold still counts as a subscription: it is paid in the portal, never bought twice.
  await change({ change: { status: "unpaid" }, event: "customer.subscription.updated" });
  await page.reload();
  await expect(page.getByText("Your subscription is on hold")).toBeVisible();
  await expect(page.getByRole("button", { name: /Manage card/ })).toBeVisible();
  expect((await ask()).status).toBe(409);
  await change({ change: { status: "canceled" }, event: "customer.subscription.deleted" });
  expect((await call(page, "/api/account")).body).toMatchObject({
    plan: "free",
    subscription: null,
  });

  // Two checkout tabs can't end in two subscriptions: opening the second closes the first.
  const first = (await ask()).body as unknown as { url: string };
  const second = (await ask()).body as unknown as { url: string };
  expect((await request.get(first.url)).status()).toBe(410);
  await request.get(second.url);
  expect((await call(page, "/api/account")).body).toMatchObject({ plan: "starter" });
  const known = `${STRIPE}/test/subscriptions?workspace=${customer.workspace.id}`;
  const running = async () =>
    ((await (await request.get(known)).json()) as { status: string }[]).filter(
      (entry) => entry.status !== "canceled",
    ).length;
  expect(await running()).toBe(1);

  // Deleting the account ends billing.
  const { email } = (await call(page, "/api/account")).body as unknown as { email: string };
  const removed = await call(page, "/api/account", {
    method: "DELETE",
    json: { email, password: PASSWORD },
  });
  expect(removed.status).toBe(200);
  expect(await running()).toBe(0);
});

test("a Business owner invites a teammate, who can't touch billing", async ({ page, browser }) => {
  await signUp(page);
  await subscribe(page, "Business");
  const id = await makeOrder(page, SMALL, "Shared order");
  await page.goto("/settings/team");
  await page.getByRole("button", { name: "Create invite link" }).click();
  const link = await page.getByLabel("Invite link").inputValue();

  const context = await browser.newContext();
  const mate = await context.newPage();
  await mate.goto(link);
  await expect(mate.getByRole("link", { name: "Create an account to join" })).toBeVisible();
  await signUp(mate, "/invite");
  await mate.getByRole("button", { name: "Join the team" }).click();
  await mate.waitForURL("**/dashboard");
  await expect(mate.getByRole("link", { name: "Shared order" }).first()).toBeVisible();
  expect((await call(mate, "/api/billing/portal", { json: {} })).status).toBe(403);
  expect((await call(mate, "/api/team", { json: {} })).status).toBe(403);

  // The teammate's own workspace is still there, and only theirs to open.
  const picker = mate.getByLabel("Workspace");
  const team = await picker.inputValue();
  await picker.selectOption({ label: "Inkwell Tees (yours)" });
  await expect(mate.getByRole("link", { name: "Shared order" })).toHaveCount(0);
  await expect(picker).not.toHaveValue(team);
  const foreign = { method: "PUT", json: { id: randomUUID() } };
  expect((await call(mate, "/api/account/workspace", foreign)).status).toBe(404);
  await picker.selectOption(team);
  await expect(mate.getByRole("link", { name: "Shared order" }).first()).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: /^Remove / }).click();
  await page.getByRole("button", { name: "Remove member" }).click();
  await expect(page.getByRole("button", { name: /^Remove / })).toHaveCount(0);
  expect((await call(mate, `/api/orders/${id}`)).status).toBe(404);
  await context.close();
});

test("one shop can't reach another shop's orders", async ({ page, browser }) => {
  await signUp(page);
  const id = await makeOrder(page);
  const { order } = (await call(page, `/api/orders/${id}`)).body as unknown as { order: object };
  const context = await browser.newContext();
  const other = await context.newPage();
  await signUp(other);
  expect((await call(other, `/api/orders/${id}`)).status).toBe(404);
  expect(
    (await call(other, `/api/orders/${id}`, { method: "PATCH", json: { name: "Mine" } })).status,
  ).toBe(404);
  await call(other, `/api/orders/${id}`, { method: "DELETE" });
  expect((await call(other, "/api/orders", { json: { order, version: 1 } })).status).toBe(404);
  expect((await call(other, "/api/billing/checkout", { json: { orderId: id } })).status).toBe(404);
  expect((await call(page, `/api/orders/${id}`)).status).toBe(200);
  // A form on another site can't act for someone who is logged in.
  const crossSite = await page.request.delete(`/api/orders/${id}`);
  expect(crossSite.status()).toBe(403);
  await context.close();
});

test("password reset, then account deletion", async ({ page }) => {
  const address = await signUp(page);
  await makeOrder(page, MESSY_CSV);
  await page.getByRole("button", { name: "Log out" }).click();
  await page.waitForURL("**/login");
  expect((await call(page, "/api/orders")).status).toBe(401);

  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await page.getByLabel("Email").fill(address);
  await page.getByRole("button", { name: "Email me a link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.goto(await emailLink(address, /reset/i));
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL("**/reset-password");
  await page.getByLabel("New password").fill("a different password");
  await page.getByRole("button", { name: "Save password" }).click();
  await page.waitForURL("**/dashboard");

  await page.goto("/settings/account");
  await page.getByRole("button", { name: "Delete account" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/to confirm/).fill(address);
  await dialog.getByLabel("Password").fill(PASSWORD);
  await dialog.getByRole("button", { name: "Delete account" }).click();
  await expect(dialog.getByText("That password isn't right.")).toBeVisible();
  await dialog.getByLabel("Password").fill("a different password");
  await dialog.getByRole("button", { name: "Delete account" }).click();
  await page.waitForURL("**/?deleted=1");
  expect((await call(page, "/api/orders")).status).toBe(401);
});
