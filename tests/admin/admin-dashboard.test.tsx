import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AdminDashboard } from "../../src/components/admin/admin-dashboard";
import { summarizeTraffic } from "../../src/lib/admin/traffic";
import { adminDemoMetrics } from "../../src/lib/admin/demo-data";

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  AreaChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  BarChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Area: () => null,
  Bar: () => null,
  CartesianGrid: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
}));

describe("AdminDashboard", () => {
  it("labels demo metrics and states its privacy boundary", () => {
    render(<AdminDashboard metrics={adminDemoMetrics} />);

    expect(screen.getByText("Demo data")).toBeInTheDocument();
    expect(
      screen.getByText(/customer invoice values are never shown/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/support@invoicereconcile.com/i)).toBeInTheDocument();
  });

  it("updates the visitor card, traffic coverage and source table for the same calendar period", () => {
    const end = "2026-12-11T21:00:00Z";
    const measuredTraffic = summarizeTraffic(["2026-11-14", "2026-11-15"].map(date => ({
      event_name: "page_view", occurred_at: date + "T15:00:00Z", anonymous_id: "same-browser",
      session_id: date, referrer_host: "www.google.com",
    })), [], end, "invoicereconcile.com");
    render(<AdminDashboard metrics={{ ...adminDemoMetrics, dataMode: "live", generatedAt: end, measuredTraffic }} />);
    const range = screen.getByLabelText("Dashboard date range");
    const visitors = screen.getByText("Unique visitors").closest("article")!;
    const coverage = screen.getByLabelText("Traffic coverage");
    fireEvent.change(range, { target: { value: "28d" } });
    expect(within(visitors).getByText("1")).toBeVisible();
    expect(coverage).toHaveTextContent("2 page views");
    expect(coverage).toHaveTextContent("2 sessions referred by Google");
    expect(screen.getByText("Google referral")).toBeVisible();
    fireEvent.change(range, { target: { value: "7d" } });
    expect(within(visitors).getByText("0")).toBeVisible();
    expect(coverage).toHaveTextContent("0 page views");
    expect(coverage).toHaveTextContent("Last recorded view on Nov 15, 2026");
    expect(screen.queryByText("Google referral")).toBeNull();
  });

  it("applies date, status, and search filters to the signup history", () => {
    render(<AdminDashboard metrics={adminDemoMetrics} />);

    fireEvent.change(screen.getByLabelText("Dashboard date range"), {
      target: { value: "7d" },
    });
    fireEvent.change(
      screen.getByLabelText("Filter signups by subscription status"),
      { target: { value: "trialing" } },
    );
    fireEvent.change(screen.getByLabelText("Search signups"), {
      target: { value: "Dani" },
    });

    const signupSection = screen.getByRole("heading", {
      name: "Signups and customer history",
    }).closest("section");
    expect(signupSection).not.toBeNull();
    expect(within(signupSection!).getByText("Dani Kim")).toBeInTheDocument();
    expect(within(signupSection!).queryByText("Elliot Chen")).not.toBeInTheDocument();
  });
});
