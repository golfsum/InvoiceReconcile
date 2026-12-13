import Link from "next/link";
import { canonicalMetadata } from "@/content/seo/seo-components";
import { ToolShell } from "../_components/tool-shell";
import { TimeCalculator } from "./time-calculator";

export const metadata = canonicalMetadata(
  "Free Reconciliation Time & Cost Calculator",
  "How many hours does your team spend reconciling deposits each month? Estimate monthly hours and annual labor cost in three inputs. No signup.",
  "/tools/reconciliation-time-calculator",
);

export default function ReconciliationTimeCalculatorPage() {
  return (
    <ToolShell
      title="Free reconciliation time and cost calculator"
      description="Estimate how many hours your team spends matching deposits to invoices each month. Change the three inputs to see your monthly hours and annual labor cost."
      note="No signup or file upload. Your numbers stay in this browser."
    >
      <TimeCalculator />
      <section className="mt-12 max-w-3xl border-t pt-8" aria-labelledby="monthly-example">
        <h2 id="monthly-example" className="text-2xl font-semibold">How long does it take to reconcile 500 payments?</h2>
        <p className="mt-4 leading-7 text-muted-strong">
          At 3 minutes per payment, 500 payments take 1,500 minutes, or 25 staff hours a month.
          At $35 per hour, that costs $875 a month or $10,500 a year. These are example inputs you can replace with your own.
        </p>
        <h3 className="mt-6 text-lg font-semibold">Include the time spent on exceptions</h3>
        <p className="mt-2 leading-7 text-muted-strong">
          Time a mix of straightforward deposits and payments that need research. If 40 take 2 minutes each and 10 take 7 minutes each,
          the total is 150 minutes. Divide by 50 payments to get a 3-minute average.
        </p>
        <p className="mt-5 leading-7">
          See <Link className="font-semibold text-brand underline" href="/resources/how-to-reconcile-bank-deposits-with-invoices">three worked deposit examples</Link> or
          try the <Link className="font-semibold text-brand underline" href="/tools/lump-sum-invoice-matcher">free invoice sum matcher</Link> for a single payment covering several invoices.
        </p>
      </section>
    </ToolShell>
  );
}
