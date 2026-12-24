import { parseFile, parsePasted } from "@/core/import/file";
import { ImportError } from "@/core/import/limits";
import { exportDocument, exportZip, unprintable } from "@/core/export";
import { loadFonts, type LoadedFonts } from "@/core/export/font";
import type { DocKind, RenderOptions } from "@/core/documents/types";
import type { ExportFormat } from "@/core/export";
import type { Order } from "@/core/types";

export type EngineRequest =
  | { type: "parse-file"; name: string; bytes: ArrayBuffer }
  | { type: "parse-text"; text: string }
  | {
      type: "export";
      order: Order;
      kind: DocKind | "all";
      format: ExportFormat;
      options: RenderOptions;
    }
  | { type: "unprintable"; order: Order };

export type EngineReply =
  | { id: number; ok: true; value: unknown }
  | { id: number; ok: false; message: string; code?: string };

let fonts: Promise<LoadedFonts> | null = null;

function getFonts(): Promise<LoadedFonts> {
  const load = async (name: string) => {
    const response = await fetch(`${self.location.origin}/fonts/${name}`);
    if (!response.ok)
      throw new Error("The document font didn't load. Check your connection and try again.");
    return new Uint8Array(await response.arrayBuffer());
  };
  fonts ??= Promise.all([load("NotoSans-Regular.ttf"), load("NotoSans-Bold.ttf")])
    .then(([regular, bold]) => loadFonts({ regular, bold }))
    .catch((error: unknown) => {
      fonts = null;
      throw error;
    });
  return fonts;
}

async function handle(request: EngineRequest): Promise<unknown> {
  switch (request.type) {
    case "parse-file":
      return parseFile(request.name, new Uint8Array(request.bytes));
    case "parse-text":
      return parsePasted(request.text);
    case "export": {
      const { order, kind, format, options } = request;
      if (kind === "all" || format === "zip") return exportZip(order, options, await getFonts());
      return exportDocument(order, kind, format, options, await getFonts());
    }
    case "unprintable":
      return unprintable(request.order, await getFonts());
  }
}

self.onmessage = async (event: MessageEvent<{ id: number; request: EngineRequest }>) => {
  const { id, request } = event.data;
  try {
    self.postMessage({ id, ok: true, value: await handle(request) } satisfies EngineReply);
  } catch (error) {
    self.postMessage({
      id,
      ok: false,
      message: error instanceof Error ? error.message : "Something went wrong.",
      code: error instanceof ImportError ? error.code : undefined,
    } satisfies EngineReply);
  }
};
