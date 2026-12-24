/** Measures the engine on generated orders. Run with `pnpm bench`. */
import { readFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { detectImport } from "../src/core/build/detect";
import { DEFAULT_RENDER_OPTIONS } from "../src/core/documents/types";
import { exportDocument } from "../src/core/export";
import { loadFonts } from "../src/core/export/font";
import { parseFile } from "../src/core/import/file";
import { createOrder } from "../src/core/order";
import { reconcile } from "../src/core/reconcile";
import { validateOrder } from "../src/core/validate/validate";

const fonts = loadFonts({
  regular: readFileSync("public/fonts/NotoSans-Regular.ttf"),
  bold: readFileSync("public/fonts/NotoSans-Bold.ttf"),
});
const pick = <T>(list: T[], index: number): T => list[index % list.length]!;

async function time<T>(label: string, run: () => T | Promise<T>): Promise<T> {
  const start = performance.now();
  const value = await run();
  console.log(`  ${label.padEnd(28)} ${(performance.now() - start).toFixed(0).padStart(7)} ms`);
  return value;
}

async function main() {
  for (const rows of [100, 1_000, 10_000]) {
    console.log(`${rows.toLocaleString("en-US")} rows`);
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Orders");
    sheet.addRow([
      "Order ID",
      "Name",
      "Email",
      "Product",
      "Size",
      "Color",
      "Qty",
      "Design",
      "Print Location",
      "Notes",
    ]);
    for (let row = 0; row < rows; row += 1) {
      const person = Math.floor(row / 2);
      sheet.addRow([
        1000 + person,
        `Person ${person}`,
        `p${person}@example.com`,
        pick(["T-Shirt", "Hoodie", "Cap"], row * 7),
        pick(["S", "Medium", "L", "XL", "2XL"], row * 3),
        pick(["Black", "navy", "Red", "Heather Gray"], row * 5),
        1 + (row % 3),
        pick(["Logo A", "Logo B", "Crest"], row),
        "Full Front",
        row % 40 === 0 ? "Rush" : "",
      ]);
    }
    const bytes = new Uint8Array(await workbook.xlsx.writeBuffer());
    const file = await time("read .xlsx", () => parseFile("bench.xlsx", bytes));
    const order = await time("detect, import, validate", () =>
      createOrder({
        sheet: file.sheets[0]!,
        config: detectImport(file.sheets[0]!).config,
        name: "Bench",
        sourceName: "bench.xlsx",
      }),
    );
    await time("validate again", () => validateOrder(order));
    const check = await time("reconcile", () => reconcile(order));
    if (!check.ok) throw new Error("Counts do not match");
    for (const [kind, format] of [
      ["purchasing", "pdf"],
      ["production", "pdf"],
      ["packing", "pdf"],
      ["labels", "pdf"],
      ["summary", "xlsx"],
    ] as const) {
      const out = await time(`${kind} ${format}`, () =>
        exportDocument(order, kind, format, DEFAULT_RENDER_OPTIONS, fonts),
      );
      if (kind === "packing")
        console.log(
          `  ${"  size".padEnd(28)} ${(out.bytes.length / 1024 / 1024).toFixed(1).padStart(7)} MB`,
        );
    }
  }
}
void main();
