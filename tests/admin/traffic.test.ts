import { describe, expect, it } from "vitest";
import { calendarPeriod, summarizeTraffic } from "@/lib/admin/traffic";
import { filterAdminReportingRows } from "@/lib/admin/reporting-scope";

const end = "2026-12-11T23:45:00Z";
const view = (day: string, visitor: string, session: string, referrer = "") => ({
  event_name: "page_view", occurred_at: day + "T12:00:00Z", anonymous_id: visitor, session_id: session, referrer_host: referrer,
});

describe("consented traffic periods", () => {
  it("counts quiet calendar days and keeps the preceding comparison separate", () => {
    const { current, previous } = calendarPeriod([], end, 28);
    expect(current).toHaveLength(28);
    expect(current[0]).toMatchObject({ date: "2026-11-14", visitors: 0 });
    expect(current.at(-1)?.date).toBe("2026-12-11");
    expect(previous).toHaveLength(28);
    expect(previous.at(-1)?.date).toBe("2026-11-13");
  });

  it("counts a returning browser once per period and separates sessions, Google referrals, and views", () => {
    const events = [
      view("2026-12-11", "browser-a", "session-2"),
      view("2026-11-14", "browser-a", "session-1", "www.google.co.uk"),
      view("2026-11-14", "browser-a", "session-1", "www.google.co.uk"),
      { ...view("2026-12-10", "browser-b", "session-3", "google.com.example.org"), utm_source: "email" },
      { ...view("2026-12-11", "browser-a", "session-2"), event_name: "pricing_viewed" },
      view("2026-11-13", "browser-a", "prior"),
      view("2026-09-18", "browser-c", "old"),
      view("2026-12-12", "browser-d", "future"),
    ];
    const summary = summarizeTraffic(events, [], end, "invoicereconcile.com");
    expect(summary.periods["28d"]).toMatchObject({ visitors: 2, sessions: 3, googleSessions: 1, pageViews: 4, previousVisitors: 1 });
    expect(summary.periods["28d"].acquisition).toContainEqual(expect.objectContaining({source: "Google referral", visitors: 1}));
    expect(summary.periods["7d"].googleSessions).toBe(0);
    expect(summary.periods.all.visitors).toBe(3);
    expect(JSON.stringify(summary)).not.toMatch(/browser-a|session-1/);
  });

  it("does not let old visits or excluded internal events inflate current traffic", () => {
    const events = [view("2026-09-18", "old", "prior"), view("2026-12-11", "qa", "recent")];
    const filtered = filterAdminReportingRows({ analytics_events: events }, [{ kind: "anonymous", subject_id: "qa" }]);
    const summary = summarizeTraffic(filtered.analytics_events, [], end, "invoicereconcile.com");
    expect(summary.periods["30d"].visitors).toBe(0);
    expect(summary.periods.all.visitors).toBe(1);
    expect(summary.lastView).toBe("2026-09-18T12:00:00Z");
  });
});
