import { expect, test, type Page } from "@playwright/test";

/**
 * Selects robots in turn and sends each to dock until one confirms.
 *
 * The simulator is allowed to say no ("Robot busy" at random, "Already
 * charging", an offline robot), and those are correct outcomes, not test
 * failures. What must never happen is a command left pending or timed out,
 * so each attempt has to settle as confirmed or failed before trying the next.
 */
async function dockFirstWillingRobot(page: Page) {
  const rows = page.getByRole("listbox", { name: "Robots" }).getByRole("option");
  await expect(rows.first()).toBeVisible();

  for (let i = 0; i < 8; i++) {
    const row = rows.nth(i);
    const name = (await row.locator("span.font-medium").textContent()) ?? "";
    await row.click();

    const details = page.getByRole("region", { name: `${name} details` });
    const dock = details.getByRole("button", { name: "Send to dock" });
    await expect(details).toBeVisible();
    if (!(await dock.isEnabled())) continue; // no signal from this robot right now

    await dock.click();
    const settled = details
      .getByRole("list", { name: "Recent commands" })
      .getByText(/^Send to dock: (confirmed|failed)/);
    // Command timeout is 5 s; a reply should come well before that.
    await expect(settled).toBeVisible({ timeout: 5_000 });
    if ((await settled.textContent())?.includes("confirmed")) return;
  }
  throw new Error("No robot accepted a dock command in 8 tries");
}

test("live server: robots appear, and a dock command is confirmed", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("status").filter({ hasText: "Live" })).toBeVisible();
  await expect(page.getByRole("tabpanel", { name: "Fleet" }).getByText("20 robots")).toBeVisible();
  await expect(page.getByText("Demo mode")).toHaveCount(0);

  await dockFirstWillingRobot(page);
});

test("demo mode: the in-browser simulation accepts commands too", async ({ page }) => {
  await page.goto("/?demo");

  // The badge also holds a screen-reader explanation, hence the prefix match.
  await expect(page.getByRole("banner").getByText(/^Demo mode/)).toBeVisible();
  await dockFirstWillingRobot(page);
});
