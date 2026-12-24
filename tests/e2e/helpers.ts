import { readFile } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";
import { unzipSync } from "fflate";

/** A store export with the usual mess: mixed sizes, a repeated line, a missing size and a total row. */
export const MESSY_CSV = `Walk for Willow orders,,,,,,
Name,Email,Item,Colour,Size,Qty,Print
Ana Ruiz,ana@example.com,Tee,Navy,Large,2,Willow Logo
Ben Cole,ben@example.com,Tee,navy,XXL,1,Willow Logo
Cy Dunn,cy@example.com,Hoodie,Black,,1,Willow Logo
Dee Fox,dee@example.com,Tee,Black,sm,3,Willow Logo
Dee Fox,dee@example.com,Tee,Black,sm,3,Willow Logo
"=HYPERLINK(""http://evil.example"")",eve@example.com,Tee,Black,M,1,Willow Logo
Total,,,,,11,
`;

export async function uploadCsv(page: Page, text: string, name = "willow.csv") {
  await page.goto("/orders/new");
  await page
    .getByLabel("Order spreadsheet")
    .setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from(text) });
  await expect(page.getByRole("heading", { name: "Check what each column means" })).toBeVisible();
}

export async function download(page: Page, act: () => Promise<void>) {
  const [file] = await Promise.all([page.waitForEvent("download"), act()]);
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}

export async function pdfText(bytes: Uint8Array): Promise<string> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const document = await getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
  const pages: string[] = [];
  for (let number = 1; number <= document.numPages; number++) {
    const content = await (await document.getPage(number)).getTextContent();
    pages.push(content.items.map((item) => ("str" in item ? item.str : "")).join(" "));
  }
  return pages.join("\n");
}

export const unzip = (bytes: Uint8Array) => unzipSync(new Uint8Array(bytes));
