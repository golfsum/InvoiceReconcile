import type { AdminUserRecord, DailyAdminMetric } from "./types";
import { aggregateAcquisitionSources } from "./aggregations";

export const rangeOptions = [
  { key: "7d", label: "Last 7 days", days: 7 },
  { key: "28d", label: "Last 28 days", days: 28 },
  { key: "30d", label: "Last 30 days", days: 30 },
  { key: "90d", label: "Last 90 days", days: 90 },
  { key: "all", label: "All available", days: 0 },
] as const;
export type RangeKey = typeof rangeOptions[number]["key"];

const dayMs = 86_400_000;
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function bounds(end: string, days: number) {
  const last = Date.parse(end.slice(0, 10));
  const start = last - (days - 1) * dayMs;
  return { from: days ? dayOf(start) : "", to: dayOf(last), previousFrom: days ? dayOf(start - days * dayMs) : "" };
}

// A quiet day still occupies one day of the window. Never substitute an older visit.
export function calendarPeriod(daily: DailyAdminMetric[], end: string, days: number) {
  const { from, to, previousFrom } = bounds(end, days);
  const byDate = new Map(daily.map(row => [row.date, row]));
  const current: DailyAdminMetric[] = [];
  const previous: DailyAdminMetric[] = [];
  const earliest = daily[0]?.date || to;
  const start = Date.parse(previousFrom || earliest);
  for (let time = start; time <= Date.parse(to); time += dayMs) {
    const date = dayOf(time);
    const rows = date < from ? previous : current;
    rows.push(byDate.get(date) ?? {
      date, visitors: 0, sessions: 0, signupStarts: 0, signups: 0, activations: 0, subscriptions: 0,
      importsCompleted: 0, processed: 0, autoMatched: 0, sentToReview: 0, rejected: 0, failedJobs: 0,
    });
  }
  return { current, previous };
}

const value = (v: unknown) => typeof v === "string" ? v : "";
export function acquisitionSource(input: unknown) {
  const source = value(input).trim();
  if (!source || source === "unattributed") return "Unattributed";
  if (source === "direct") return "Direct / unknown";
  if (source === "referral") return "Referral";
  return source.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

// Only aggregate results leave the server. Visitor and session IDs stay here.
export function summarizeTraffic(events: Record<string, unknown>[], users: AdminUserRecord[], end: string, siteHost: string) {
  const views = events
    .filter(row => ["page_view", "site_visit", "pricing_viewed"].includes(value(row.event_name)))
    .map(row => {
      const referrer = value(row.referrer_host).toLowerCase();
      const google = /^(www\.)?google\.(com|[a-z]{2}|(?:com|co)\.[a-z]{2})$/.test(referrer);
      const source = row.utm_source ? acquisitionSource(row.utm_source)
        : google ? "Google referral"
        : referrer && referrer !== siteHost ? "Referral" : "Direct / unknown";
      return {
        date: value(row.occurred_at).slice(0, 10), at: value(row.occurred_at),
        visitor: value(row.anonymous_id) || value(row.user_id), session: value(row.session_id),
        pageView: row.event_name === "page_view", source, google,
      };
    })
    .filter(view => view.visitor && view.date && view.date <= end.slice(0, 10))
    .sort((a, b) => a.at.localeCompare(b.at));

  function period(days: number) {
    const { from, to, previousFrom } = bounds(end, days);
    const seen = new Set<string>();
    const previous = new Set<string>();
    const sessions = new Set<string>();
    const googleSessions = new Set<string>();
    const counts = new Map<string, number>();
    let pageViews = 0;
    for (const row of views) {
      if (row.date < previousFrom) continue;
      if (row.date < from) {
        previous.add(row.visitor);
        continue;
      }
      if (row.pageView) pageViews++;
      if (row.session) {
        sessions.add(row.session);
        if (row.google) googleSessions.add(row.session);
      }
      if (seen.has(row.visitor)) continue;
      seen.add(row.visitor);
      counts.set(row.source, (counts.get(row.source) || 0) + 1);
    }
    const signups = users.filter(user => user.signedUpAt.slice(0, 10) >= from && user.signedUpAt.slice(0, 10) <= to);
    const sources = Array.from(counts, ([source, visitors]) => ({ source, visitors }));
    return {
      visitors: seen.size, previousVisitors: previous.size, sessions: sessions.size, pageViews,
      googleSessions: googleSessions.size, acquisition: aggregateAcquisitionSources(sources, signups),
    };
  }

  return {
    lastView: views.findLast(row => row.pageView)?.at ?? null,
    periods: Object.fromEntries(rangeOptions.map(({key, days}) => [key, period(days)])) as Record<RangeKey, ReturnType<typeof period>>,
  };
}
