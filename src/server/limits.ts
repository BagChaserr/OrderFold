import "server-only";
import { createHmac } from "node:crypto";
import { env } from "./env";
import { HttpError, logFailure } from "./http";
import { adminClient } from "./supabase";

/**
 * A keyed hash, so the database never holds an IP address. x-forwarded-for is trusted because the
 * app is meant to run behind a host that sets it, such as Vercel. See DEPLOYMENT.md for others.
 */
export function visitorKey(request: Request): string {
  const address = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  return createHmac("sha256", env.visitorHashSecret).update(address).digest("hex").slice(0, 32);
}

const memory = new Map<string, { since: number; count: number }>();

function hitMemory(key: string, limit: number, seconds: number): boolean {
  const now = Date.now();
  const entry = memory.get(key);
  if (!entry || now - entry.since > seconds * 1000) {
    if (memory.size > 10_000) memory.clear();
    memory.set(key, { since: now, count: 1 });
    return true;
  }
  entry.count += 1;
  return entry.count <= limit;
}

/** Counted in the database so it holds across servers. If that fails, each server counts for itself. */
export async function rateLimit(key: string, limit: number, seconds: number): Promise<void> {
  let allowed: boolean;
  try {
    const { data, error } = await adminClient().rpc("hit_rate_limit", {
      p_key: key,
      p_limit: limit,
      p_seconds: seconds,
    });
    if (error) throw error;
    allowed = data === true;
  } catch (error) {
    logFailure("rate-limit", error);
    allowed = hitMemory(key, limit, seconds);
  }
  if (!allowed)
    throw new HttpError(
      429,
      "That's a lot of requests in a short time. Wait a minute and try again.",
    );
}
