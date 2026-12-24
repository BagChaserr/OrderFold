import ExcelJS from "exceljs";
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { parseFile, parsePasted } from "@/core/import/file";
import { IMPORT_LIMITS, type ImportError } from "@/core/import/limits";
import { detectDelimiter } from "@/core/import/text-table";
import { assertSafeZip } from "@/core/import/zip-guard";
import { detectImport } from "@/core/build/detect";
import { orderFrom } from "../helpers";

const bytes = (text: string) => new TextEncoder().encode(text);
const texts = (rows: { text: string }[][]) => rows.map((row) => row.map((cell) => cell.text));

async function xlsx(build: (workbook: ExcelJS.Workbook) => void): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  build(workbook);
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}

async function errorCode(run: () => unknown): Promise<string> {
  try {
    await run();
  } catch (error) {
    return (error as ImportError).code;
  }
  return "no error";
}

describe("text files", () => {
  it("reads CSV with quotes, commas and line breaks inside cells", async () => {
    const file = await parseFile(
      "a.csv",
      bytes('Name,Notes\r\n"Smith, John","Line 1\r\nLine 2"\r\n'),
    );
    expect(texts(file.sheets[0]!.rows)).toEqual([
      ["Name", "Notes"],
      ["Smith, John", "Line 1\nLine 2"],
    ]);
  });

  it.each([
    [",", "a,b,c\n1,2,3"],
    ["\t", "a\tb\tc\n1\t2\t3"],
    [";", "a;b;c\n1,5;2;3"],
    ["|", "a|b|c\n1|2|3"],
  ])("detects the %j delimiter", (delimiter, text) => {
    expect(detectDelimiter(text)).toBe(delimiter);
  });

  it("reads UTF-8 with a BOM, UTF-16 and Windows-1252", async () => {
    const withBom = new Uint8Array([0xef, 0xbb, 0xbf, ...bytes("Name,Size\nZoë,M")]);
    expect((await parseFile("a.csv", withBom)).sheets[0]!.rows[0]![0]!.text).toBe("Name");

    const utf16 = new Uint8Array([
      0xff,
      0xfe,
      ...Array.from("Name\tSize\nZoë\tM").flatMap((c) => [c.charCodeAt(0), 0]),
    ]);
    expect((await parseFile("a.csv", utf16)).sheets[0]!.rows[1]![0]!.text).toBe("Zoë");

    const latin = new Uint8Array(Array.from("Name,Size\nZoë,M").map((c) => c.charCodeAt(0)));
    expect((await parseFile("a.csv", latin)).sheets[0]!.rows[1]![0]!.text).toBe("Zoë");
  });

  it("keeps international characters", async () => {
    const names = ["Łukasz", "Nguyễn", "Ñandú", "Ольга", "山田"];
    const file = await parseFile(
      "a.csv",
      bytes(`Name,Size\n${names.map((name) => `${name},M`).join("\n")}`),
    );
    expect(file.sheets[0]!.rows.slice(1).map((row) => row[0]!.text)).toEqual(names);
  });

  it("keeps blank rows so row numbers match the spreadsheet", async () => {
    const file = await parseFile("a.csv", bytes("Name,Size\n\nAnn,M"));
    expect(file.sheets[0]!.rows).toHaveLength(3);
    expect(file.sheets[0]!.rows[2]![0]!.text).toBe("Ann");
  });

  it("reads cells pasted from a spreadsheet", () => {
    const file = parsePasted("Name\tSize\nSmith, Ann\tM");
    expect(texts(file.sheets[0]!.rows)).toEqual([
      ["Name", "Size"],
      ["Smith, Ann", "M"],
    ]);
  });
});

describe("files that can't be imported", () => {
  it.each([
    ["an empty file", "a.csv", new Uint8Array(), "empty"],
    ["only spaces", "a.csv", bytes("  \n \n"), "empty"],
    ["only separators", "a.csv", bytes(",,\n,,"), "empty"],
    ["a PDF", "a.pdf", bytes("%PDF-1.7"), "unsupported-type"],
    ["binary data", "a.csv", new Uint8Array([1, 0, 2, 0]), "unsupported-type"],
    ["an old .xls", "a.xls", new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0]), "legacy-xls"],
    [
      "a password-protected workbook",
      "a.xlsx",
      new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0]),
      "password-protected",
    ],
    ["a cut-off workbook", "a.xlsx", new Uint8Array([0x50, 0x4b, 3, 4, 1, 2, 3]), "corrupt"],
    ["a Google Sheets shortcut", "a.gsheet", bytes("{}"), "google-shortcut"],
  ])("explains %s", async (_, name, data, code) => {
    expect(await errorCode(() => parseFile(name, data))).toBe(code);
  });

  it("refuses files that are too large, too long or too wide", async () => {
    expect(
      await errorCode(() => parseFile("a.csv", new Uint8Array(IMPORT_LIMITS.maxFileBytes + 1))),
    ).toBe("too-large");
    expect(
      await errorCode(() => parseFile("a.csv", bytes("a,b\n".repeat(IMPORT_LIMITS.maxRows + 1)))),
    ).toBe("too-many-rows");
    expect(
      await errorCode(() => parseFile("a.csv", bytes("a,".repeat(IMPORT_LIMITS.maxColumns + 1)))),
    ).toBe("too-many-columns");
    expect(await errorCode(() => parseFile("a.csv", bytes(`a,b\n${"x".repeat(6000)},1`)))).toBe(
      "cell-too-long",
    );
  });

  it("refuses a zip that isn't a workbook", async () => {
    expect(
      await errorCode(() => parseFile("a.xlsx", zipSync({ "hello.txt": strToU8("hi") }))),
    ).toBe("unsupported-type");
  });

  it("stops a decompression bomb by measuring real output", async () => {
    const bomb = zipSync({
      "xl/workbook.xml": new Uint8Array(IMPORT_LIMITS.maxUncompressedBytes + 1024),
    });
    expect(bomb.length).toBeLessThan(1024 * 1024);
    expect(await errorCode(() => parseFile("a.xlsx", bomb))).toBe("unsafe-archive");
    // Forge the sizes in every header; the guard must not trust them.
    const small = zipSync({ "a.xml": new Uint8Array(100_000) });
    expect(() => assertSafeZip(small, { maxUncompressedBytes: 50_000, maxZipEntries: 10 })).toThrow(
      /expands/,
    );
  });

  it("stops archives with too many entries", () => {
    const many = zipSync(
      Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`${i}.xml`, strToU8("x")])),
    );
    expect(() => assertSafeZip(many, { maxUncompressedBytes: 1e6, maxZipEntries: 20 })).toThrow(
      /expands/,
    );
  });
});

describe("Excel files", () => {
  it("lists every worksheet with data, visible ones first", async () => {
    const data = await xlsx((workbook) => {
      workbook.addWorksheet("Lists", { state: "hidden" }).addRow(["S"]);
      workbook.addWorksheet("Empty");
      workbook.addWorksheet("Orders").addRow(["Name", "Size"]);
      workbook.addWorksheet("Extra").addRow(["More"]);
    });
    const file = await parseFile("a.xlsx", data);
    expect(file.sheets.map((sheet) => [sheet.name, sheet.hidden])).toEqual([
      ["Orders", false],
      ["Extra", false],
      ["Lists", true],
    ]);
  });

  it("keeps leading zeros from text and from number formats", async () => {
    const data = await xlsx((workbook) => {
      const sheet = workbook.addWorksheet("A");
      sheet.addRow(["Player", "Number"]);
      sheet.addRow(["Ann", "07"]);
      sheet.addRow(["Bo", 7]).getCell(2).numFmt = "00";
      sheet.addRow(["Cy", 0]).getCell(2).numFmt = "00";
      sheet.addRow(["Di", 7]);
    });
    const file = await parseFile("a.xlsx", data);
    expect(file.sheets[0]!.rows.slice(1).map((row) => row[1]!.text)).toEqual([
      "07",
      "07",
      "00",
      "7",
    ]);
  });

  it("uses saved formula results and never runs formulas", async () => {
    const data = await xlsx((workbook) => {
      const sheet = workbook.addWorksheet("A");
      sheet.addRow(["Name", "Product", "Size", "Qty"]);
      sheet.addRow(["Ann", "Tee", "M", { formula: "1+1", result: 2 }]);
      sheet.addRow(["Bo", "Tee", "M", { formula: "1+1" }]);
      sheet.addRow(["Cy", "Tee", { error: "#REF!" }, 1]);
    });
    const file = await parseFile("a.xlsx", data);
    const order = orderFrom(file.sheets[0]!);
    expect(order.items.map((item) => item.quantity)).toEqual([2, null, 1]);
    expect(order.items[2]!.size).toBe("");
    expect(order.importIssues.map((issue) => [issue.code, issue.rows])).toEqual([
      ["error-value", [4]],
      ["formula-no-value", [3]],
      ["formula-cells", [2]],
    ]);
  });

  it("reads rich text, links, dates, booleans and merged cells", async () => {
    const data = await xlsx((workbook) => {
      const sheet = workbook.addWorksheet("A");
      sheet.addRow([
        { richText: [{ text: "Logo " }, { text: "A", font: { bold: true } }] },
        { text: "Ann", hyperlink: "mailto:a@example.com" },
        new Date(Date.UTC(2026, 0, 5)),
        true,
      ]);
      sheet.getCell("A2").value = "Merged";
      sheet.mergeCells("A2:A3");
      sheet.getCell("B3").value = "x";
    });
    const rows = texts((await parseFile("a.xlsx", data)).sheets[0]!.rows);
    expect(rows[0]).toEqual(["Logo A", "Ann", "2026-01-05", "TRUE"]);
    expect(rows[2]![0]).toBe("Merged");
  });

  it("keeps row numbers when the data starts lower down", async () => {
    const data = await xlsx((workbook) => {
      const sheet = workbook.addWorksheet("A");
      sheet.getCell("A4").value = "Name";
      sheet.getCell("B4").value = "Size";
      sheet.getCell("A6").value = "Ann";
      sheet.getCell("B6").value = "M";
    });
    const sheet = (await parseFile("a.xlsx", data)).sheets[0]!;
    expect(detectImport(sheet).config.headerRow).toBe(3);
    expect(sheet.rows[5]![0]!.text).toBe("Ann");
  });
});
