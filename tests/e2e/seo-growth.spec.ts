import { expect, test } from "@playwright/test";
import { rejectOptionalAnalytics } from "./helpers";

const articles = [
  ["accounts-receivable-reconciliation-example", "Accounts receivable reconciliation example: invoices to closing balance"],
  ["how-to-reconcile-bank-deposits-with-invoices", "How to reconcile bank deposits with invoices"],
  ["cash-application-explained-for-small-businesses", "What is cash application? Meaning, process and examples"],
] as const;

for (const [slug, title] of articles) {
  test(`SEO article ${slug} renders with canonical and dated structured data`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const response = await page.goto(`/resources/${slug}`);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `https://invoicereconcile.com/resources/${slug}`);
    const bankGuide = slug === "how-to-reconcile-bank-deposits-with-invoices";
    await expect(page.locator("time")).toHaveText(bankGuide ? "Updated December 12, 2026" : "Updated September 5, 2026");
    const schema = await page.locator('script[type="application/ld+json"]').evaluateAll((elements) => elements.map((element) => JSON.parse(element.textContent || "{}")));
    expect(schema.find((item) => item["@type"] === "Article").dateModified).toBe(bankGuide ? "2026-12-12" : "2026-09-05");
    await expect(page.getByRole("table")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    expect(errors).toEqual([]);
  });
}

test("new guide leads to the working sample matcher", async ({ page }) => {
  await page.goto("/resources/how-to-reconcile-bank-deposits-with-invoices");
  await rejectOptionalAnalytics(page);
  await page.getByRole("link", { name: "Test the $4,725 example", exact: true }).click();
  await expect(page).toHaveURL(/\/tools\/lump-sum-invoice-matcher$/);
  await page.getByRole("button", { name: "Find combinations" }).click();
  const results = page.getByRole("region", { name: "Possible invoice combinations" });
  await expect(results).toContainText("Found 1 exact combination");
  for (const invoice of ["INV-2108", "INV-2141", "INV-2190"]) await expect(results).toContainText(invoice);
  await page.getByLabel("Payment amount", { exact: true }).fill("0");
  await page.getByRole("button", { name: "Find combinations" }).click();
  await expect(page.locator("form").getByRole("alert")).toContainText("Enter a positive payment amount");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});

test("footer links expose previously unlinked hubs and core pages", async ({ page, request }) => {
  await page.goto("/");
  for (const href of ["/solutions", "/industries", "/invoice-reconciliation-software", "/accounts-receivable-reconciliation"]) {
    await expect(page.locator(`footer a[href="${href}"]`)).toHaveCount(1);
    expect((await request.get(href)).status()).toBe(200);
  }
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const [slug] of articles) expect(sitemap).toContain(`/resources/${slug}`);
});

test("calculator updates live and sends the landing view only after consent", async ({ page }) => {
  const events: { eventName: string; path: string }[] = [];
  await page.route("**/api/analytics/events", async route => {
    events.push(route.request().postDataJSON());
    await route.fulfill({ status: 202, json: { accepted: true } });
  });
  await page.goto("/tools/reconciliation-time-calculator");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Free reconciliation time and cost calculator");
  await expect(page.getByRole("button", { name: "Accept analytics" })).toBeVisible();
  expect(events).toEqual([]);
  await page.getByRole("button", { name: "Accept analytics" }).click();
  await expect.poll(() => events.length).toBe(1);
  expect(events[0]).toMatchObject({ eventName: "page_view", path: "/tools/reconciliation-time-calculator" });
  const results = page.getByRole("region", { name: "Estimated effort" });
  await expect(results).toContainText("$10,500");
  await page.getByLabel("Payments per month", { exact: true }).fill("1000");
  await expect(results).toContainText("$21,000");
  await expect(results).toContainText("50 hours/month");
  await expect(page.getByRole("link", { name: "three worked deposit examples" })).toHaveAttribute("href", "/resources/how-to-reconcile-bank-deposits-with-invoices");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});
