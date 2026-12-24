/** Builds the sample PDFs on the website from the built-in sample orders. Run: pnpm samples */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { acknowledge, editItems, finalizeOrder } from "../src/core/order";
import {
  DEFAULT_LABEL_SETTINGS,
  type DocKind,
  type RenderOptions,
} from "../src/core/documents/types";
import { exportDocument } from "../src/core/export";
import { loadFonts } from "../src/core/export/font";
import { createSampleOrder, findSample } from "../src/core/samples";
import { reviewOrder } from "../src/core/validate/validate";
import type { Order } from "../src/core/types";

const OUT = "public/samples";
const NOW = new Date("2026-03-02T15:00:00Z");
const fonts = loadFonts({
  regular: new Uint8Array(readFileSync("public/fonts/NotoSans-Regular.ttf")),
  bold: new Uint8Array(readFileSync("public/fonts/NotoSans-Bold.ttf")),
});
const options: RenderOptions = {
  paper: "letter",
  blackAndWhite: false,
  purchasingView: "matrix",
  slipsPerPage: "one",
  labels: DEFAULT_LABEL_SETTINGS,
  branding: null,
};

function prepare(id: string): Order {
  let order = createSampleOrder(findSample(id)!, {
    id: "5a3e1c52-0f6b-4a57-9d6e-2b1f7c9a4e10",
    now: NOW,
  });
  for (const issue of reviewOrder(order).errors) {
    const result = issue.field === "size" ? editItems(order, issue.itemIds, "size", "YL") : null;
    if (result?.ok) order = result.order;
  }
  order = acknowledge(
    order,
    reviewOrder(order).openWarnings.map((issue) => issue.id),
  );
  return finalizeOrder(order);
}

const SAMPLES: [string, DocKind][] = [
  ["corporate", "purchasing"],
  ["embroidery", "production"],
  ["fundraiser", "packing"],
  ["fundraiser", "labels"],
  ["youth-baseball", "personalization"],
];

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
for (const [sample, kind] of SAMPLES) {
  const file = await exportDocument(prepare(sample), kind, "pdf", options, fonts);
  writeFileSync(`${OUT}/${kind}.pdf`, file.bytes);
  execFileSync("pdftoppm", [
    "-r",
    "110",
    "-f",
    "1",
    "-singlefile",
    "-png",
    `${OUT}/${kind}.pdf`,
    `${OUT}/${kind}`,
  ]);
}
console.log(`Wrote ${SAMPLES.length} samples to ${OUT}`);
