// A stand-in for Stripe's API, used only by the cloud end-to-end tests. It keeps everything in
// memory, takes no payments, and lets a test complete a checkout and deliver signed webhooks.
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import Stripe from "stripe";

const PORT = Number(process.env.FAKE_STRIPE_PORT ?? 3299);
const APP = process.env.APP_URL ?? "http://localhost:3200";
const SECRET = process.env.STRIPE_WEBHOOK_SECRET ?? "";
const stripe = new Stripe("sk_test_stand_in");
const id = (prefix) => `${prefix}_${randomBytes(8).toString("hex")}`;
const customers = new Map();
const sessions = new Map();
const subscriptions = new Map();

const deliver = async (type, object, eventId = id("evt")) => {
  const payload = JSON.stringify({
    id: eventId,
    object: "event",
    type,
    data: { object },
    created: Math.floor(Date.now() / 1000),
  });
  const header = stripe.webhooks.generateTestHeaderString({ payload, secret: SECRET });
  const response = await fetch(`${APP}/api/billing/webhook`, {
    method: "POST",
    headers: { "stripe-signature": header },
    body: payload,
  });
  return { status: response.status, body: await response.json(), eventId };
};

const subscription = (customer, price, status = "active") => ({
  id: id("sub"),
  object: "subscription",
  customer,
  status,
  cancel_at_period_end: false,
  cancel_at: null,
  created: Math.floor(Date.now() / 1000),
  items: {
    object: "list",
    data: [
      {
        id: id("si"),
        price: { id: price },
        current_period_end: Math.floor(Date.now() / 1000) + 30 * 86_400,
      },
    ],
  },
});

createServer(async (request, response) => {
  let body = "";
  for await (const chunk of request) body += chunk;
  const url = new URL(request.url, "http://localhost");
  const reply = (value, status = 200) => {
    response.writeHead(status, { "content-type": "application/json" });
    response.end(JSON.stringify(value));
  };
  const path = url.pathname;
  try {
    if (path === "/health") return reply({ ok: true });
    if (path === "/v1/customers" && request.method === "POST") {
      const customer = { id: id("cus"), object: "customer" };
      customers.set(new URLSearchParams(body).get("metadata[workspace_id]"), customer.id);
      return reply(customer);
    }
    if (path.startsWith("/v1/customers/") && request.method === "DELETE") {
      const customer = path.split("/").at(-1);
      for (const entry of subscriptions.values())
        if (entry.customer === customer) entry.status = "canceled";
      return reply({ id: customer, object: "customer", deleted: true });
    }
    if (path === "/v1/subscriptions")
      return reply({
        object: "list",
        has_more: false,
        data: [...subscriptions.values()].filter(
          (entry) => entry.customer === url.searchParams.get("customer"),
        ),
      });
    if (path === "/v1/checkout/sessions" && request.method === "GET")
      return reply({
        object: "list",
        has_more: false,
        data: [...sessions.values()].filter(
          (entry) => entry.customer === url.searchParams.get("customer") && entry.status === "open",
        ),
      });
    const expiring = path.match(/^\/v1\/checkout\/sessions\/(\w+)\/expire$/);
    if (expiring) {
      const session = sessions.get(expiring[1]);
      session.status = "expired";
      return reply(session);
    }
    if (path === "/v1/checkout/sessions") {
      const form = new URLSearchParams(body);
      const session = {
        id: id("cs_test"),
        object: "checkout.session",
        mode: form.get("mode"),
        customer: form.get("customer"),
        payment_status: "unpaid",
        status: "open",
        price: form.get("line_items[0][price]"),
        success_url: form.get("success_url"),
        subscription: null,
        metadata: {
          workspace_id: form.get("metadata[workspace_id]"),
          order_id: form.get("metadata[order_id]") ?? undefined,
        },
        url: "",
      };
      session.url = `http://localhost:${PORT}/pay/${session.id}`;
      sessions.set(session.id, session);
      return reply(session);
    }
    if (path === "/v1/billing_portal/sessions")
      return reply({ id: id("bps"), url: `${APP}/settings/billing?portal=opened` });
    const found = path.match(/^\/v1\/subscriptions\/(\w+)$/);
    if (found) {
      const entry = subscriptions.get(found[1]);
      if (!entry)
        return reply(
          {
            error: {
              type: "invalid_request_error",
              code: "resource_missing",
              message: "No such subscription",
            },
          },
          404,
        );
      if (request.method === "DELETE") entry.status = "canceled";
      return reply(entry);
    }
    // Controls for the tests.
    if (path === "/test/subscriptions")
      return reply(
        [...subscriptions.values()].filter(
          (entry) => entry.customer === customers.get(url.searchParams.get("workspace")),
        ),
      );
    if (path.startsWith("/pay/")) {
      const session = sessions.get(path.slice(5));
      if (session.status !== "open") return reply({ error: "This checkout page expired" }, 410);
      session.status = "complete";
      session.payment_status = "paid";
      if (session.mode === "subscription") {
        const created = subscription(session.customer, session.price);
        subscriptions.set(created.id, created);
        session.subscription = created.id;
      }
      await deliver("checkout.session.completed", session);
      response.writeHead(303, { location: session.success_url });
      return response.end();
    }
    if (path === "/test/subscription") {
      const { workspace, change, event, eventId } = JSON.parse(body);
      const entry = [...subscriptions.values()].findLast(
        (item) => item.customer === customers.get(workspace),
      );
      const { price, ...rest } = change;
      Object.assign(entry, rest);
      if (price) entry.items.data[0].price.id = price;
      return reply(await deliver(event, entry, eventId));
    }
    return reply(
      { error: { type: "invalid_request_error", message: `Not implemented: ${path}` } },
      404,
    );
  } catch (error) {
    return reply({ error: { message: String(error) } }, 500);
  }
}).listen(PORT, () => console.log(`Stand-in Stripe on ${PORT}`));
