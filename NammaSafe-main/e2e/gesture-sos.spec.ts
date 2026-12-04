import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

async function drawS(page: Page) {
  const pad = page.getByRole("img", { name: "GestureSOS drawing pad" });
  await expect(pad).toHaveAttribute("aria-disabled", "false");
  await pad.scrollIntoViewIfNeeded();
  const bounds = (await pad.boundingBox())!;
  for (let index = 0; index <= 40; index++) {
    const t = index / 40;
    const x = 0.5 + 0.21 * Math.sin((t - 0.5) * Math.PI * 2.6);
    const y = 0.16 + t * 0.68;
    await page.mouse.move(bounds.x + bounds.width * x, bounds.y + bounds.height * y);
    if (index === 0) await page.mouse.down();
  }
  await page.mouse.up();
}

test.use({
  viewport: { width: 390, height: 844 },
  geolocation: { latitude: 12.97, longitude: 77.59, accuracy: 20 },
  permissions: ["geolocation"],
});

test("GestureSOS cancels safely, updates location, and resolves the session", async ({ page }) => {
  const email = `gesture-${randomUUID()}@example.test`;
  const password = `Test-${randomUUID()}`;
  await page.goto("/register");
  await page.getByLabel("Name", { exact: true }).fill("Gesture Test");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Account created. You can sign in.");
  await page.getByRole("link", { name: "Citizen sign in" }).click();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/home\/?$/);

  await page.goto("/contacts");
  await page.getByLabel("Name", { exact: true }).fill("Synthetic Trusted Contact");
  await page.getByLabel("Phone number").fill("+12025550105");
  await page.getByLabel("Relationship").fill("Friend");
  await page.getByRole("button", { name: "Add contact" }).click();
  await page.getByRole("button", { name: "Verify in demo" }).click();
  await expect(page.getByText("Demo verification recorded")).toBeVisible();

  const activations: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/sos/activate"))
      activations.push(request.url());
  });
  await page.goto("/sos/gesture");
  await page.getByLabel("Synthetic Trusted Contact").check();
  await expect(page.getByText("Synthetic Hostel Desk · hostel")).toBeVisible();
  await drawS(page);
  await expect(page.getByRole("status").filter({ hasText: "Starting in 5 seconds" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel GestureSOS" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Gesture cancelled" })).toBeVisible();

  await drawS(page);
  await page.getByRole("link", { name: "Emergency SOS controls" }).click();
  await expect(page).toHaveURL(/\/sos\/?$/);
  await page.getByRole("link", { name: "GestureSOS", exact: true }).click();
  await page.getByLabel("Synthetic Trusted Contact").check();
  await drawS(page);
  await expect(page.getByRole("heading", { name: "GestureSOS active" })).toBeVisible();
  expect(activations).toHaveLength(1);
  await expect(page.getByText("Location updated.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Show recipient links" }).click();
  await expect(
    page.getByRole("button", { name: "Copy link for Synthetic Hostel Desk" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Copy link for Synthetic Trusted Contact" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Resolve emergency" }).click();
  await expect(page.getByText("Session resolved. Location sharing stopped.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry location" })).toHaveCount(0);
});
