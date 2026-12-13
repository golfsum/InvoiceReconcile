import "server-only";
import { createHash } from "node:crypto";
import { getSupabaseServiceClient } from "@/lib/supabase/service";
import { checkRateLimit, type RateLimitResult } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";

const limits = {
  "analytics-ip": { limit: 60, windowSeconds: 60 },
  "analytics-visitor": { limit: 30, windowSeconds: 60 },
  "analytics-dedupe": { limit: 1, windowSeconds: 2 },
} as const;

export async function checkAnalyticsLimit(prefix: keyof typeof limits, key: string): Promise<RateLimitResult> {
  const { limit, windowSeconds } = limits[prefix];
  const database = getSupabaseServiceClient();
  if (!database && process.env.NODE_ENV !== "production") {
    return checkRateLimit({ prefix, key, limit, windowSeconds });
  }
  try {
    if (database) {
      const { data, error } = await database.rpc("ir_check_analytics_limit", {
        p_scope: prefix,
        p_digest: createHash("sha256").update(`${prefix}:${key}`).digest("hex"),
      });
      if (!error && typeof data?.allowed === "boolean" && Number.isInteger(data.remaining) && Number.isFinite(data.resetAt)) {
        return { allowed: data.allowed, limit, remaining: data.remaining, resetAt: data.resetAt, source: "supabase" };
      }
    }
  } catch {
    // Fail closed without logging the request or the visitor's identifiers.
  }
  logger.error({ prefix }, "Analytics rate check unavailable");
  return { allowed: false, limit, remaining: 0, resetAt: Date.now() + windowSeconds * 1000, source: "unavailable" };
}
