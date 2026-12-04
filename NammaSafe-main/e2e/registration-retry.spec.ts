import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("registration releases the form after a stalled request and retries against FastAPI", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    const realFetch = window.fetch.bind(window);
    let firstRegistration = true;
    window.fetch = (input, init) => {
      if (firstRegistration && String(input).endsWith("/auth/register")) {
        firstRegistration = false;
        return new Promise(() => {});
      }
      return realFetch(input, init);
    };
  });

  await page.goto("/register");
  await page.getByLabel("Name", { exact: true }).fill("Synthetic Retry");
  await page.getByLabel("Email").fill(`retry-${randomUUID()}@example.test`);
  await page.getByLabel("Password", { exact: true }).fill(`Test-${randomUUID()}`);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.getByRole("button", { name: "Working…" })).toBeDisabled();
  await expect(page.getByRole("alert")).toContainText("took too long", { timeout: 17_000 });
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeEnabled();
  await retry.click();
  await expect(page.getByRole("status")).toHaveText("Account created. You can sign in.");
});
