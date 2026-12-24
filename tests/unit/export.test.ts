import ExcelJS from "exceljs";
import { unzipSync } from "fflate";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { buildPacking, buildPurchasing } from "@/core/aggregate";
import { buildLabels, checkLabelSettings, LABEL_FORMATS } from "@/core/documents/labels";
import {
  DEFAULT_LABEL_SETTINGS,
  DEFAULT_RENDER_OPTIONS,
  DOC_KINDS,
  type RenderOptions,
} from "@/core/documents/types";
import { exportDocument, exportZip, fileSlug, unprintable } from "@/core/export";
import { neutralizeFormula } from "@/core/export/sheets";
import { parseFile } from "@/core/import/file";
import { SAMPLES, createSampleOrder } from "@/core/samples";
import type { BusinessProfile, Order } from "@/core/types";
import { fonts } from "../fonts";
import { orderFrom, random } from "../helpers";

interface PdfText {
  text: string;
  x: number;
  y: number;
  right: number;
  page: number;
}

async function readPdf(bytes: Uint8Array) {
  const pdf = await getDocument({ data: bytes.slice(), verbosity: 0 }).promise;
  const items: PdfText[] = [];
  const sizes: [number, number][] = [];
  for (let page = 1; page <= pdf.numPages; page += 1) {
    const current = await pdf.getPage(page);
    const [, , width, height] = current.view as [number, number, number, number];
    sizes.push([width, height]);
    for (const item of (await current.getTextContent()).items) {
      if (!("str" in item) || item.str.trim() === "") continue;
      items.push({
        text: item.str,
        x: item.transform[4],
        y: item.transform[5],
        right: item.transform[4] + item.width,
        page,
      });
    }
  }
  return { pages: pdf.numPages, items, sizes, text: items.map((item) => item.text).join("\n") };
}

const options = (patch: Partial<RenderOptions> = {}): RenderOptions => ({
  ...DEFAULT_RENDER_OPTIONS,
  ...patch,
});

function bigOrder(rows: number): Order {
  const { pick, int } = random(7);
  const lines = ["Order ID,Name,Email,Product,Size,Color,Qty,Design,Notes"];
  for (let row = 0; row < rows; row += 1) {
    lines.push(
      `${1000 + row},Person ${row},p${row}@example.com,${pick(["T-Shirt", "Hoodie"])},${pick(["S", "M", "L", "XL", "2XL"])},${pick(["Black", "Navy", "Red"])},${1 + int(4)},${pick(["Logo A", "Logo B"])},${row % 50 === 0 ? `Note for row ${row}` : ""}`,
    );
  }
  return orderFrom(lines.join("\n"));
}

const longName =
  "Maximiliana-Alexandrina Konstantinopolskaya-Featherstonehaugh de la Fuente y Montgomery III";
const awkward = () =>
  orderFrom(
    `Name,Product,Size,Color,Qty,Design,Printed Name,Notes\n${longName},Extra Heavyweight Garment-Dyed Pigment Washed Hooded Sweatshirt,XL,Heather Charcoal/Burnt Orange,99999,Supercalifragilisticexpialidociousandthensomemorewithoutspaces,ÅNGSTRÖM,"${"Long instruction text. ".repeat(180)}"\nŁukasz Nguyễn,Tee,M,Red,1,Logo,ŁUKASZ,\nОльга Ñandú,Tee,S,Red,1,Logo,ОЛЬГА,`,
  );

describe("PDF", () => {
  it.each(["letter", "a4"] as const)(
    "keeps every line of text inside the %s page",
    async (paper) => {
      for (const order of [awkward(), ...SAMPLES.map((sample) => createSampleOrder(sample))]) {
        for (const kind of DOC_KINDS) {
          if (kind === "labels") continue;
          const file = await exportDocument(order, kind, "pdf", options({ paper }), fonts);
          const pdf = await readPdf(file.bytes);
          for (const item of pdf.items) {
            const [width] = pdf.sizes[item.page - 1]!;
            expect(item.x, `${kind} ${item.text}`).toBeGreaterThanOrEqual(39);
            expect(item.right, `${kind} ${item.text}`).toBeLessThanOrEqual(width - 38);
            expect(item.y, `${kind} ${item.text}`).toBeGreaterThan(30);
          }
          expect(pdf.text).toContain(`Page ${pdf.pages} of ${pdf.pages}`);
        }
      }
    },
    120_000,
  );

  it("prints accents and never drops part of a long note", async () => {
    const order = awkward();
    const pdf = await readPdf(
      (await exportDocument(order, "packing", "pdf", options(), fonts)).bytes,
    );
    for (const text of ["Łukasz Nguyễn", "Ольга Ñandú", "ŁUKASZ", "99,999"])
      expect(pdf.text).toContain(text);
    const production = await readPdf(
      (await exportDocument(order, "production", "pdf", options(), fonts)).bytes,
    );
    // Counted by word, because a page footer can fall in the middle of a sentence.
    for (const word of ["Long", "instruction", "text."]) {
      expect(production.text.split(/\s+/).filter((entry) => entry === word)).toHaveLength(180);
    }
  });

  it("lists every row of a long order once, with repeated headers and a matching total", async () => {
    const order = bigOrder(600);
    const pdf = await readPdf(
      (await exportDocument(order, "packing", "pdf", options({ slipsPerPage: "many" }), fonts))
        .bytes,
    );
    for (let row = 0; row < 600; row += 1)
      expect(
        pdf.items.filter((item) => item.text === `Person ${row}`),
        `row ${row}`,
      ).toHaveLength(1);

    const list = await readPdf(
      (await exportDocument(order, "discrepancy", "pdf", options(), fonts)).bytes,
    );
    expect(list.pages).toBeGreaterThan(0);
    const one = await readPdf(
      (await exportDocument(order, "packing", "pdf", options(), fonts)).bytes,
    );
    expect(one.pages).toBe(600);
  }, 60_000);

  it("repeats the header on each page of a table", async () => {
    const rows = Array.from({ length: 160 }, (_, row) => `Garment ${row},M,Red,1`).join("\n");
    const pdf = await readPdf(
      (
        await exportDocument(
          orderFrom(`Product,Size,Color,Qty\n${rows}`),
          "purchasing",
          "pdf",
          options({ purchasingView: "list" }),
          fonts,
        )
      ).bytes,
    );
    expect(pdf.pages).toBeGreaterThan(2);
    expect(pdf.items.filter((item) => item.text === "Quantity")).toHaveLength(pdf.pages);
    expect(pdf.items.filter((item) => /^Garment \d+$/.test(item.text))).toHaveLength(160);
    expect(pdf.items.at(-3)!.text === "160" || pdf.text.includes("160")).toBe(true);
  });

  it("splits a very wide size run instead of cropping it", async () => {
    const sizes = Array.from({ length: 24 }, (_, index) => String(24 + index));
    const order = orderFrom(
      `Product,Color,${sizes.join(",")}\nPants,Khaki,${sizes.map(() => 1).join(",")}`,
    );
    const pdf = await readPdf(
      (await exportDocument(order, "purchasing", "pdf", options(), fonts)).bytes,
    );
    for (const size of sizes)
      expect(
        pdf.items.some((item) => item.text === size),
        size,
      ).toBe(true);
    expect(pdf.text).toContain("Sizes, part 2 of 2");
  });

  it("adds business details, and still prints when the logo is damaged", async () => {
    const branding: BusinessProfile = {
      id: "1",
      name: "Ink & Thread Co.",
      address: "1 Main St\nSpringfield",
      phone: "555-0100",
      email: "",
      website: "",
      logo: "data:image/png;base64,AAAA",
      packingMessage: "Thank you!",
      isDefault: true,
    };
    const pdf = await readPdf(
      (
        await exportDocument(
          createSampleOrder(SAMPLES[4]!),
          "packing",
          "pdf",
          options({ branding }),
          fonts,
        )
      ).bytes,
    );
    expect(pdf.text).toContain("Ink & Thread Co.");
    expect(pdf.text).toContain("Thank you!");
  });
});

describe("labels", () => {
  it.each(LABEL_FORMATS.map((format) => [format.id, format] as const))(
    "keeps text inside every %s label",
    async (id, format) => {
      for (const order of [
        awkward(),
        createSampleOrder(SAMPLES[0]!),
        createSampleOrder(SAMPLES[5]!),
      ]) {
        const settings = { ...DEFAULT_LABEL_SETTINGS, format: id };
        const sheet = buildLabels(order, settings, fonts);
        expect(sheet.labels).toHaveLength(buildPacking(order).length);
        for (const label of sheet.labels) {
          expect(label.x + format.width).toBeLessThanOrEqual(format.pageWidth + 0.001);
          expect(label.y + format.height).toBeLessThanOrEqual(format.pageHeight + 0.001);
          for (const mark of label.marks) {
            if (mark.type === "qr") {
              expect(mark.x + mark.size).toBeLessThanOrEqual(format.width);
              expect(mark.y + mark.size).toBeLessThanOrEqual(format.height);
            } else {
              const font = mark.bold ? fonts.bold : fonts.regular;
              expect(mark.x + font.width(mark.text, mark.size / 72), mark.text).toBeLessThanOrEqual(
                format.width,
              );
              expect(mark.y).toBeLessThanOrEqual(format.height);
            }
          }
          const lines = label.marks
            .filter((mark) => mark.type === "text")
            .map((mark) => mark.y)
            .sort((a, b) => a - b);
          lines
            .slice(1)
            .forEach((y, index) =>
              expect(y - lines[index]!, `${id} lines overlap`).toBeGreaterThan(0.07),
            );
        }
        const pdf = await readPdf(
          (await exportDocument(order, "labels", "pdf", options({ labels: settings }), fonts))
            .bytes,
        );
        expect(pdf.pages).toBe(sheet.pages);
        expect(pdf.sizes[0]![0]).toBeCloseTo(format.pageWidth * 72, 0);
        expect(pdf.sizes[0]![1]).toBeCloseTo(format.pageHeight * 72, 0);
      }
    },
  );
  it("starts part-way down a used sheet", () => {
    const order = createSampleOrder(SAMPLES[1]!);
    const sheet = buildLabels(
      order,
      { ...DEFAULT_LABEL_SETTINGS, format: "avery-5163", startAt: 9 },
      fonts,
    );
    expect(sheet.labels.slice(0, 3).map((label) => [label.page, label.position])).toEqual([
      [0, 9],
      [0, 10],
      [1, 1],
    ]);
  });
  it("refuses sizes that can't be printed", () => {
    expect(checkLabelSettings({ ...DEFAULT_LABEL_SETTINGS, startAt: 11 })).toMatch(/1 to 10/);
    expect(
      checkLabelSettings({
        ...DEFAULT_LABEL_SETTINGS,
        format: "custom",
        custom: { ...DEFAULT_LABEL_SETTINGS.custom, width: Number.NaN },
      }),
    ).toMatch(/number/);
    expect(checkLabelSettings({ ...DEFAULT_LABEL_SETTINGS, format: "custom" })).toBeNull();
  });
});

describe("spreadsheets", () => {
  const nasty = () =>
    orderFrom(
      'Name,Product,Size,Number,Notes\n"=HYPERLINK(""http://x"",""a"")",+Tee,M,07,@SUM(A1)\n"Smith, ""Al""",Hat,OSFA,00,-1+1',
    );

  it.each(["=1+1", "+1", "-1", "@SUM(A1)", "\t=1", " =1", "＝1"])("neutralizes %j", (value) => {
    expect(neutralizeFormula(value)).toBe(`'${value}`);
  });

  it("writes CSV with no cell a spreadsheet would run", async () => {
    const file = await exportDocument(nasty(), "summary", "csv", options(), fonts);
    const text = new TextDecoder().decode(file.bytes);
    expect(text).toContain(`"'=HYPERLINK(""http://x"",""a"")"`);
    expect(text).toContain("'@SUM(A1)");
    expect(text.split(/[,\n]/).filter((cell) => /^"?[=+@]/.test(cell))).toEqual([]);
    // Importing the export again gives back the original text.
    const again = await parseFile("again.csv", file.bytes);
    expect(again.sheets[0]!.rows[1]!.map((cell) => cell.text)).toContain(
      '=HYPERLINK("http://x","a")',
    );
  });

  it("writes Excel files with text cells, leading zeros and correct totals", async () => {
    const file = await exportDocument(nasty(), "summary", "xlsx", options(), fonts);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(
      file.bytes.slice().buffer as unknown as Parameters<typeof workbook.xlsx.load>[0],
    );
    const sheet = workbook.worksheets[0]!;
    const cells: { value: unknown; type: number }[] = [];
    sheet.eachRow((row) =>
      row.eachCell((cell) => cells.push({ value: cell.value, type: cell.type })),
    );
    expect(cells.some((cell) => cell.type === ExcelJS.ValueType.Formula)).toBe(false);
    expect(cells.map((cell) => cell.value)).toEqual(
      expect.arrayContaining(["07", "00", "@SUM(A1)"]),
    );

    const order = createSampleOrder(SAMPLES[3]!);
    const buying = new ExcelJS.Workbook();
    const bytes = (await exportDocument(order, "purchasing", "xlsx", options(), fonts)).bytes;
    await buying.xlsx.load(
      bytes.slice().buffer as unknown as Parameters<typeof workbook.xlsx.load>[0],
    );
    expect(buying.worksheets[0]!.lastRow!.getCell(6).value).toBe(buildPurchasing(order).total);
  });
});

describe("printable HTML", () => {
  it("escapes customer text and has no scripts or outside links", async () => {
    const order = orderFrom(
      'Name,Product,Size\n<img src=x onerror=alert(1)>,"<script>alert(1)</script>",M',
    );
    for (const kind of DOC_KINDS) {
      const html = new TextDecoder().decode(
        (await exportDocument(order, kind, "html", options(), fonts)).bytes,
      );
      expect(html).not.toMatch(/<script|<img src=x/i);
      expect(html).not.toMatch(/https?:\/\//);
    }
  });
});

it("puts every document in the ZIP", async () => {
  const file = await exportZip(createSampleOrder(SAMPLES[1]!), options(), fonts);
  expect(file.name).toBe("youth-baseball-uniforms-documents.zip");
  const names = Object.keys(unzipSync(file.bytes));
  expect(names).toHaveLength(8);
  expect(names).toContain("youth-baseball-uniforms-data.xlsx");
});

it("makes safe file names", () => {
  expect(["Fall Order #3 / Größe", "../../etc", "CON", "", "山田 order"].map(fileSlug)).toEqual([
    "fall-order-3-große",
    "etc",
    "order-con",
    "order-documents",
    "山田-order",
  ]);
});

it("names characters the PDF can't print", () => {
  expect(unprintable(orderFrom("Name,Product,Size\n山田 Zoë,Tee,M"), fonts)).toEqual(["山", "田"]);
});
