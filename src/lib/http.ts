import { StoreError } from "@/lib/store/types";
import type { DenyReason } from "@/core/billing/entitlements";
import type { PlanId } from "@/core/billing/plans";

export interface UpgradeInfo {
  message: string;
  reason: DenyReason;
  upgradeTo: PlanId | null;
  passHelps: boolean;
}

/** The plan doesn't include what was asked for. The page shows an upgrade prompt. */
export class UpgradeError extends Error {
  constructor(readonly info: UpgradeInfo) {
    super(info.message);
    this.name = "UpgradeError";
  }
}

async function gzip(text: string): Promise<Blob> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Response(stream).blob();
}

/** Calls this app's own API. Large orders are compressed so they fit hosting body limits. */
export async function api(
  path: string,
  init: { method?: string; json?: unknown } = {},
): Promise<Response> {
  const headers: Record<string, string> = { "X-Requested-With": "orderfold" };
  let body: BodyInit | undefined;
  if (init.json !== undefined) {
    const text = JSON.stringify(init.json);
    headers["Content-Type"] = "application/json";
    if (text.length > 20_000 && "CompressionStream" in globalThis) {
      body = await gzip(text);
      headers["X-Body-Encoding"] = "gzip";
    } else body = text;
  }
  let response: Response;
  try {
    response = await fetch(path, {
      method: init.method ?? (body ? "POST" : "GET"),
      headers,
      body,
      credentials: "same-origin",
    });
  } catch {
    throw new StoreError(
      "You're offline, or the connection dropped. Your work is still on this page. Try again in a moment.",
      "offline",
    );
  }
  if (response.ok) return response;
  const problem = (await response.json().catch(() => null)) as {
    error?: string;
    code?: StoreError["code"];
    upgrade?: UpgradeInfo;
  } | null;
  if (problem?.upgrade) throw new UpgradeError(problem.upgrade);
  throw new StoreError(
    problem?.error ?? "Something went wrong on our side. Try again in a moment.",
    problem?.code ?? "other",
  );
}
