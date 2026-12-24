import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { GUIDES, TOOLS } from "../../../src/content/nav";
import { download, pdfText } from "../helpers";

const PUBLIC = [
  "/",
  "/features",
  "/pricing",
  "/contact",
  "/privacy",
  "/terms",
  "/tools",
  "/guides",
  "/demo",
  "/help",
  ...TOOLS.map((tool) => `/tools/${tool.slug}`),
  ...GUIDES.map((guide) => `/guides/${guide.slug}`),
];
const APP = [
  "/dashboard",
  "/orders",
  "/orders/new",
  "/orders/new?sample=spirit-wear",
  "/templates",
  "/settings/business",
  "/settings/account",
  "/login",
  "/nothing-here",
];
const ORDER = [
  "",
  "/summary",
  "/purchasing",
  "/production",
  "/packing",
  "/labels",
  "/personalization",
  "/report",
];

async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await expect(page.locator("main")).toBeVisible();
}

async function audit(page: Page, where: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  const found = violations.map(
    (entry) =>
      `${entry.id}: ${entry.nodes
        .slice(0, 3)
        .map(
          (node) => `${node.target.join(" ")} ${node.failureSummary?.split("\n")[1]?.trim() ?? ""}`,
        )
        .join(" | ")}`,
  );
  expect.soft(found, `accessibility of ${where}`).toEqual([]);
}

const fits = async (page: Page, where: string) =>
  expect
    .soft(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      `sideways scroll on ${where}`,
    )
    .toBeLessThanOrEqual(0);

function watch(page: Page) {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    // The accessibility checker tries to run inside the preview, which blocks every script.
    const expected = /404|about:srcdoc.*sandboxed/.test(message.text());
    if (message.type() === "error" && !expected) problems.push(message.text());
  });
  return problems;
}

for (const scheme of ["light", "dark"] as const) {
  test.describe(`${scheme} theme`, () => {
    test.use({ colorScheme: scheme });
    test("public pages are accessible", async ({ page }) => {
      test.setTimeout(120_000);
      const problems = watch(page);
      for (const path of PUBLIC) {
        await page.goto(path);
        await settle(page);
        await audit(page, `${path} (${scheme})`);
      }
      expect(problems).toEqual([]);
    });
    test("app pages are accessible", async ({ page }) => {
      test.setTimeout(120_000);
      const problems = watch(page);
      await page.goto("/demo");
      await page.getByRole("button", { name: /High school/ }).click();
      await page.waitForURL(/\/orders\/[0-9a-f-]{36}$/);
      const order = new URL(page.url()).pathname;
      for (const path of [...ORDER.map((tab) => order + tab), ...APP]) {
        await page.goto(path);
        await settle(page);
        await audit(page, `${path} (${scheme})`);
      }
      await page.goto(order);
      await page.getByRole("button", { name: "Export" }).click();
      await audit(page, `export dialog (${scheme})`);
      expect(problems).toEqual([]);
    });
  });
}

for (const width of [360, 768]) {
  test(`nothing scrolls sideways at ${width} px`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/demo");
    await page.getByRole("button", { name: /Fraternity/ }).click();
    await page.waitForURL(/\/orders\/[0-9a-f-]{36}$/);
    const order = new URL(page.url()).pathname;
    for (const path of [...ORDER.map((tab) => order + tab), ...APP, ...PUBLIC]) {
      await page.goto(path);
      await expect(page.locator("main")).toBeVisible();
      await fits(page, path);
    }
  });
}

test("every public page has its own title, description and one heading", async ({ page }) => {
  const seen = new Map<string, string>();
  for (const path of PUBLIC) {
    await page.goto(path);
    const title = await page.title();
    const description =
      (await page.locator('meta[name="description"]').getAttribute("content")) ?? "";
    expect(seen.get(title), `${path} shares its title`).toBeUndefined();
    expect(seen.get(description), `${path} shares its description`).toBeUndefined();
    seen.set(title, path).set(description, path);
    expect(description.length, path).toBeGreaterThan(40);
    await expect(page.locator("h1")).toHaveCount(1);
    expect(await page.locator('link[rel="canonical"]').getAttribute("href"), path).toMatch(
      new RegExp(`${path === "/" ? "/?" : path}$`),
    );
  }
});

test("no link on the site is broken", async ({ page, request }) => {
  const links = new Set<string>();
  for (const path of PUBLIC) {
    await page.goto(path);
    for (const href of await page
      .locator("a[href]")
      .evaluateAll((all) => all.map((link) => (link as HTMLAnchorElement).href))) {
      const url = new URL(href);
      if (url.protocol.startsWith("http")) {
        expect(url.origin, `${path} links away to ${href}`).toBe(new URL(page.url()).origin);
        links.add(url.pathname + url.search);
      }
    }
  }
  for (const link of links) expect((await request.get(link)).status(), link).toBe(200);
});

test("the landing page demo recounts every document as a cell changes", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("1 thing to fix.")).toBeVisible();
  await page.getByRole("button", { name: "Fill in L" }).click();
  await expect(page.getByText("Every document counts 9 garments")).toBeVisible();
  await page.getByLabel("Qty for Maya Torres").fill("11");
  await expect(page.getByText("Every document counts 19 garments")).toBeVisible();
  await page.getByRole("tab", { name: "Pack" }).click();
  await expect(
    page.getByRole("tabpanel").getByRole("heading", { name: "Ava Lindgren" }),
  ).toBeVisible();
  await page.getByLabel("Qty for Maya Torres").fill("many");
  await expect(page.getByText("1 thing to fix.")).toBeVisible();
});

test("free tools work", async ({ page }) => {
  await page.goto("/tools/t-shirt-size-breakdown-calculator");
  await page.getByLabel("Sizes").fill("lg\nLarge\nXXL");
  await expect(page.getByRole("row", { name: "L 2" })).toBeVisible();
  await expect(page.getByRole("row", { name: "Total 3" })).toBeVisible();

  await page.goto("/tools/shirt-quantity-calculator");
  await page.getByLabel("People").fill("200");
  await expect(page.getByRole("row", { name: "Total 210" })).toBeVisible();

  await page.goto("/tools/jersey-number-duplicate-checker");
  await page.getByLabel("Roster").fill("12 Ana\n12 Ben\n3 Cy");
  await expect(page.getByText("Ana (12), Ben (12)")).toBeVisible();

  await page.goto("/tools/team-roster-organizer");
  const csv = await download(page, () =>
    page.getByRole("button", { name: "Download CSV" }).click(),
  );
  expect(csv.bytes.toString()).toContain("Hawks,07,Caleb Foster,YM");

  await page.goto("/tools/packing-slip-generator");
  await page.getByLabel("Customer").fill("Zoë Castellano");
  const slip = await download(page, () =>
    page.getByRole("button", { name: "Download PDF" }).click(),
  );
  const text = await pdfText(slip.bytes);
  expect(text).toContain("Zoë Castellano");
  expect(text).toContain("Slip 1 of 1");

  await page.goto("/tools/order-spreadsheet-template");
  const template = await download(page, () =>
    page.getByRole("button", { name: /Excel template: Team roster/ }).click(),
  );
  await page.goto("/orders/new");
  await page.getByLabel("Order spreadsheet").setInputFiles({
    name: template.name,
    mimeType: "application/octet-stream",
    buffer: template.bytes,
  });
  await expect(page.getByRole("radio", { name: /Team roster/ })).toBeChecked();
});
