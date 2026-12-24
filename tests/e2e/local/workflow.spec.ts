import { expect, test } from "@playwright/test";
import { download, MESSY_CSV, pdfText, unzip, uploadCsv } from "../helpers";

test("upload, map, correct, confirm, export, save and reopen", async ({ page }) => {
  await uploadCsv(page, MESSY_CSV);
  await expect(page.getByText("Found 11 garments", { exact: false })).toBeVisible();
  await page.getByLabel("Order name").fill("Willow Walk");
  await page.getByRole("button", { name: "Check this order" }).click();

  // The missing size and the repeated line both stop the order.
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
  await expect(page.getByText("1 error to fix, 1 warning to check")).toBeVisible();
  await page.getByRole("button", { name: "Export" }).click();
  await expect(page.getByText("Review this order first")).toBeVisible();
  await expect(page.getByRole("button", { name: "Download" })).toBeDisabled();
  await page.getByRole("button", { name: "Cancel" }).click();

  // Fix the size from the problem list and take out the repeated line.
  await page.getByLabel("Size for 1 line").fill("medium");
  await page.getByRole("button", { name: "Set", exact: true }).click();
  await expect(page.getByText("1 warning to check", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Remove the repeat" }).click();
  await expect(page.getByText("This order is ready")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Quantity check" }).getByText("8", { exact: true }),
  ).toHaveCount(4);

  await page.getByRole("link", { name: "Approve and see documents" }).click();
  await expect(page).toHaveURL(/\/summary$/);
  await expect(
    page.frameLocator("iframe").getByText("Every document has the same garment count."),
  ).toBeVisible();

  // Purchasing list as PDF.
  await page.getByRole("link", { name: "Purchasing", exact: true }).click();
  await page.getByRole("button", { name: "Export" }).click();
  const pdf = await download(page, () => page.getByRole("button", { name: "Download" }).click());
  expect(pdf.name).toMatch(/willow-walk.*\.pdf$/i);
  const text = await pdfText(pdf.bytes);
  expect(text).toContain("Purchasing list");
  expect(text).toContain("8");

  // Everything as one ZIP. Text that looks like a formula stays text.
  await page.getByRole("button", { name: "Export" }).click();
  await page.getByLabel("Document", { exact: true }).selectOption("all");
  const zip = await download(page, () => page.getByRole("button", { name: "Download" }).click());
  const files = unzip(zip.bytes);
  expect(Object.keys(files).length).toBeGreaterThanOrEqual(7);
  const csvs = Object.entries(files).filter(([name]) => name.endsWith(".csv"));
  for (const [, bytes] of csvs)
    expect(new TextDecoder().decode(bytes)).not.toMatch(/(^|,)"?=HYPERLINK/m);

  // The order is still there after a reload, and the export can be downloaded again.
  const url = page.url().replace(/\/purchasing$/, "");
  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: "Willow Walk" }).first()).toBeVisible();
  const again = await download(page, () =>
    page.getByRole("button", { name: "Download Willow Walk again" }).last().click(),
  );
  expect(again.name).toBe(pdf.name);
  await page.goto(url);
  await expect(page.getByRole("heading", { name: "Willow Walk" })).toBeVisible();
  await expect(page.getByLabel("Size, row 5")).toHaveValue("M");
});

test("orders can be found, renamed, duplicated, archived and deleted", async ({ page }) => {
  await uploadCsv(page, "Name,Product,Color,Size,Qty\nAna,Tee,Navy,L,2\n", "first.csv");
  await page.getByRole("button", { name: "Check this order" }).click();
  await expect(page.getByText("This order is ready")).toBeVisible();
  await page.goto("/orders");

  await page.getByRole("button", { name: "Actions for first" }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await page.getByLabel("Order name").fill("Fall tees");
  await page.getByRole("button", { name: "Rename" }).click();
  await expect(page.getByRole("link", { name: "Fall tees" })).toBeVisible();

  await page.getByRole("button", { name: "Actions for Fall tees" }).click();
  await page.getByRole("menuitem", { name: "Duplicate" }).click();
  await expect(page.getByRole("heading", { name: /Fall tees.*copy/i })).toBeVisible();
  await page.goto("/orders");
  await expect(page.getByText("2 orders")).toBeVisible();
  await page.getByLabel("Search orders").fill("copy");
  await expect(page.getByText("1 order", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: /Actions for/ }).click();
  await page.getByRole("menuitem", { name: "Archive" }).click();
  await expect(page.getByText("No orders match.")).toBeVisible();
  await page.getByLabel("Filter by status").selectOption("archived");
  await expect(page.getByRole("link", { name: /copy/i })).toBeVisible();

  await page.getByRole("button", { name: /Actions for/ }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete order" }).click();
  await page.getByLabel("Search orders").fill("");
  await page.getByLabel("Filter by status").selectOption("active");
  await expect(page.getByText("1 order", { exact: true })).toBeVisible();
});

test("editing an approved order asks for approval again, and undo works", async ({ page }) => {
  await uploadCsv(page, "Name,Product,Color,Size,Qty\nAna,Tee,Navy,L,2\n");
  await page.getByRole("button", { name: "Check this order" }).click();
  await page.getByRole("link", { name: "Approve and see documents" }).click();
  await page.getByRole("link", { name: "Review", exact: true }).click();
  const quantity = page.getByLabel("Qty, row 2");
  await expect(page.getByText("This order is ready")).toHaveCount(0);
  await quantity.fill("5");
  await quantity.press("Enter");
  await expect(page.getByText("This order is ready")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Quantity check" }).getByText("5", { exact: true }),
  ).toHaveCount(4);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(quantity).toHaveValue("2");
  await quantity.fill("lots");
  await quantity.press("Enter");
  await expect(page.getByText(/whole number/i)).toBeVisible();
});

test("a damaged file gets a plain explanation", async ({ page }) => {
  await page.goto("/orders/new");
  await page.getByLabel("Order spreadsheet").setInputFiles({
    name: "broken.xlsx",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("PK\u0003\u0004 cut off halfway"),
  });
  await expect(page.getByRole("alert").filter({ hasText: "That didn't import" })).toBeVisible();
});

test("business details print on packing slips", async ({ page }) => {
  await page.goto("/settings/business");
  await page.getByLabel("Business name").fill("Inkwell Tees");
  await page.getByLabel("Message on packing slips").fill("Thanks for your order!");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByText("Business details saved")).toBeVisible();
  await page.goto("/demo");
  await page.getByRole("button", { name: /Corporate/ }).click();
  await page.getByRole("link", { name: "Packing slips" }).click();
  const preview = page.frameLocator("iframe");
  await expect(preview.getByText("Inkwell Tees").first()).toBeVisible();
  await expect(preview.getByText("Thanks for your order!").first()).toBeVisible();
});
