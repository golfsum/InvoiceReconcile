import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/analytics/events/route";

const { rpc, insert } = vi.hoisted(() => ({ rpc: vi.fn(), insert: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn() } }));
vi.mock("@/lib/supabase/server", () => ({ getSupabaseServerClient: async () => null }));
vi.mock("@/lib/supabase/service", () => ({ getSupabaseServiceClient: () => ({ rpc, from: () => ({ insert }) }) }));

function submit() {
  return POST(new Request("https://invoicereconcile.com/api/analytics/events", {
    method: "POST", headers: { origin: "https://invoicereconcile.com", "content-type": "application/json" },
    body: JSON.stringify({ eventName: "page_view", path: "/tools", anonymousId: crypto.randomUUID(), sessionId: crypto.randomUUID(), eventId: crypto.randomUUID() }),
  }));
}
const allowed = { data: { allowed: true, remaining: 1, resetAt: 10000 }, error: null };
const denied = { data: { allowed: false, remaining: 0, resetAt: 10000 }, error: null };

describe("analytics rate checks", () => {
  beforeEach(() => {
    rpc.mockReset().mockResolvedValue(allowed);
    insert.mockReset().mockResolvedValue({ error: null });
  });

  it("runs all three checks on hashed keys before saving an event", async () => {
    const result = await submit();
    expect(result.status).toBe(202);
    expect(rpc.mock.calls.map(([, args]) => args.p_scope)).toEqual(["analytics-ip", "analytics-visitor", "analytics-dedupe"]);
    for (const [, args] of rpc.mock.calls) expect(args.p_digest).toMatch(/^[a-f0-9]{64}$/);
    expect(insert).toHaveBeenCalledTimes(1);
  });

  it("keeps service failure distinct from a rate limit", async () => {
    rpc.mockResolvedValueOnce({ error: { code: "offline" } }).mockResolvedValueOnce(denied);
    expect((await submit()).status).toBe(503);
    expect((await submit()).status).toBe(429);
    expect(insert).not.toHaveBeenCalled();
  });

  it("acknowledges duplicates without creating another page view", async () => {
    rpc.mockResolvedValueOnce(allowed).mockResolvedValueOnce(allowed).mockResolvedValueOnce(denied);
    expect(await (await submit()).json()).toMatchObject({ duplicate: true });
    expect(insert).not.toHaveBeenCalled();
  });
});
