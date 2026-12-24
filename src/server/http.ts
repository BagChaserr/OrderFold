import "server-only";
import { gunzipSync } from "node:zlib";
import { NextResponse } from "next/server";
import type { ZodType } from "zod";
import type { UpgradeInfo } from "@/lib/http";
import type { StoreError } from "@/lib/store/types";
import { IS_LOCAL } from "@/lib/mode";

type Code = StoreError["code"];

/** A refusal with a message written for the user. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code: Code = "other",
    readonly upgrade?: UpgradeInfo,
  ) {
    super(message);
  }
}

export const signedOut = () => new HttpError(401, "Log in to do that.", "signed-out");
export const notFound = (what: string) =>
  new HttpError(404, `That ${what} doesn't exist, or it's in a different workspace.`, "not-found");

/** Logs where something failed, never what the request held. Database messages can quote customer data. */
export function logFailure(where: string, error: unknown) {
  const { name, code } = (error ?? {}) as { name?: string; code?: string };
  console.error(
    JSON.stringify({ level: "error", where, name: name ?? "Unknown", code: code ?? null }),
  );
}

/** Browsers can't add this header to a cross-site request without permission, which this app never gives. */
function checkOrigin(request: Request) {
  if (request.method === "GET" || request.method === "HEAD") return;
  const site = request.headers.get("sec-fetch-site");
  if (request.headers.get("x-requested-with") !== "orderfold" || (site && site !== "same-origin")) {
    throw new HttpError(403, "This request didn't come from OrderFold.");
  }
}

type Handler<Context> = (request: Request, context: Context) => Promise<Response>;

/** Wraps an API route: cloud mode only, same-origin only, and errors become safe messages. */
export function route<Context = unknown>(
  where: string,
  handler: Handler<Context>,
): Handler<Context> {
  return async (request, context) => {
    try {
      if (IS_LOCAL) throw new HttpError(404, "Accounts are off in local mode.", "not-found");
      checkOrigin(request);
      const response = await handler(request, context);
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    } catch (error) {
      if (error instanceof HttpError) {
        return NextResponse.json(
          { error: error.message, code: error.code, upgrade: error.upgrade },
          { status: error.status, headers: { "Cache-Control": "private, no-store" } },
        );
      }
      logFailure(where, error);
      return NextResponse.json(
        { error: "Something went wrong on our side. Try again in a moment.", code: "other" },
        { status: 500 },
      );
    }
  };
}

const MAX_BODY = 6 * 1024 * 1024;
const MAX_JSON = 40 * 1024 * 1024;

async function readBounded(request: Request): Promise<Buffer> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_BODY) {
      await reader.cancel();
      throw new HttpError(413, "This order is too large to send. Split it into smaller orders.");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export async function readJson<T>(request: Request, schema: ZodType<T>): Promise<T> {
  let value: unknown;
  try {
    const body = await readBounded(request);
    const text =
      request.headers.get("x-body-encoding") === "gzip"
        ? gunzipSync(body, { maxOutputLength: MAX_JSON })
        : body;
    value = JSON.parse(text.toString("utf8"));
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, "The request couldn't be read.");
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success)
    throw new HttpError(
      400,
      parsed.error.issues[0]?.message ?? "Something in the request isn't valid.",
    );
  return parsed.data;
}

export function queryId(request: Request, name: string): string {
  const value = new URL(request.url).searchParams.get(name) ?? "";
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value))
    throw new HttpError(400, "The request couldn't be read.");
  return value;
}
