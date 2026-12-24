import type { ParsedFile, Order } from "@/core/types";
import type { ExportFile } from "@/core/export";
import type { EngineReply, EngineRequest } from "./engine.worker";

/** Runs parsing and rendering off the main thread, so large orders don't freeze the page. */
let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<
  number,
  { resolve: (value: never) => void; reject: (error: Error) => void }
>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL("./engine.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (event: MessageEvent<EngineReply>) => {
    const reply = event.data;
    const pending = waiting.get(reply.id);
    waiting.delete(reply.id);
    if (reply.ok) pending?.resolve(reply.value as never);
    else pending?.reject(new Error(reply.message));
  };
  worker.onerror = () => {
    for (const pending of waiting.values()) {
      pending.reject(
        new Error("The browser ran out of room for this order. Close other tabs and try again."),
      );
    }
    waiting.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

function run<T>(request: EngineRequest, transfer: Transferable[] = []): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const id = nextId;
    nextId += 1;
    waiting.set(id, { resolve: resolve as (value: never) => void, reject });
    getWorker().postMessage({ id, request }, transfer);
  });
}

export async function parseUpload(file: File): Promise<ParsedFile> {
  const bytes = await file.arrayBuffer();
  return run({ type: "parse-file", name: file.name, bytes }, [bytes]);
}
export const parseText = (text: string) => run<ParsedFile>({ type: "parse-text", text });
export const renderExport = (request: Omit<Extract<EngineRequest, { type: "export" }>, "type">) =>
  run<ExportFile>({ type: "export", ...request });
export const findUnprintable = (order: Order) => run<string[]>({ type: "unprintable", order });
