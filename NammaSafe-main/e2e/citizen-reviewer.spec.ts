import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

const password = process.env["NAMMASAFE_SEED_PASSWORD"]!;
const ai = process.env["NAMMASAFE_E2E_AI"] === "true";

async function signIn(page: Page, email: string, admin = false) {
  await page.goto(admin ? "/admin/login" : "/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page
    .getByRole("button", { name: admin ? "Reviewer sign in" : "Sign in", exact: true })
    .click();
  await expect(page).toHaveURL(admin ? /\/admin\/?$/ : /\/home\/?$/);
}

test("citizen incident and civic reporting, reviewer visibility, and simulated SOS lifecycle", async ({
  browser,
}) => {
  const citizenContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    permissions: ai ? ["microphone"] : [],
  });
  const reviewerContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const citizen = await citizenContext.newPage();
  const reviewer = await reviewerContext.newPage();
  const email = "citizen-" + randomUUID() + "@example.test";
  await citizen.goto("/");
  await expect(
    citizen.getByRole("heading", { name: "Your city. Your peace of mind." }),
  ).toBeVisible();
  await citizen.getByRole("link", { name: "Create account" }).click();
  await citizen.getByLabel("Name", { exact: true }).fill("Leela Demo");
  await citizen.getByLabel("Email").fill(email);
  await citizen.getByLabel("Password", { exact: true }).fill(password);
  await citizen.getByRole("button", { name: "Create account" }).click();
  await expect(citizen.getByRole("status")).toHaveText("Account created. You can sign in.");
  await expect(citizen.getByRole("link", { name: "Verify email" })).toHaveCount(0);
  await signIn(citizen, email);
  await expect(citizen.getByRole("heading", { name: "Hello, Leela" })).toBeVisible();
  await expect(citizen.getByRole("navigation", { name: "Primary navigation" })).toBeVisible();
  await citizen.getByRole("link", { name: "Manage contacts" }).click();
  await citizen.getByLabel("Name", { exact: true }).fill("Synthetic Contact");
  await citizen.getByLabel("Phone number").fill("+910000000000");
  await citizen.getByLabel("Relationship").fill("Friend");
  await citizen.getByRole("button", { name: "Add contact" }).click();
  await citizen.getByRole("button", { name: "Verify in demo" }).click();
  await expect(citizen.getByText("Demo verification recorded")).toBeVisible();
  await citizen.goto("/safety-network");
  await expect(citizen.getByRole("heading", { name: "Safety network" })).toBeVisible();
  await expect(citizen.getByText("Synthetic Contact", { exact: true })).toBeVisible();
  await expect(citizen.getByRole("link", { name: "Share location" })).toHaveAttribute(
    "href",
    "/location-share",
  );

  if (!ai)
    await citizen.addInitScript(() => {
      Object.defineProperty(navigator, "mediaDevices", {
        value: {
          getUserMedia: () =>
            Promise.reject(new DOMException("Denied for test", "NotAllowedError")),
        },
      });
    });
  await citizen.goto("/report/voice");
  if (ai) {
    await citizen.getByRole("button", { name: "Start recording" }).click();
    await expect(citizen.getByRole("button", { name: "Stop", exact: true })).toBeVisible();
    await expect(citizen.getByRole("timer")).toHaveText("0:05", { timeout: 8000 });
    await citizen.getByRole("button", { name: "Stop", exact: true }).click();
    await citizen.getByRole("checkbox", { name: /consent to processing/ }).check();
    await citizen.getByRole("button", { name: "Transcribe recording" }).click();
    await expect(citizen.getByLabel("Editable transcript")).not.toHaveValue("", { timeout: 65000 });
    await citizen.getByRole("button", { name: "Analyze transcript" }).click();
    await expect(citizen.getByRole("heading", { name: /AI suggestions/ })).toBeVisible({
      timeout: 90000,
    });
  } else {
    await expect(
      citizen.getByText(/Transcription and AI analysis are currently unavailable/),
    ).toBeVisible();
    await citizen.getByRole("button", { name: "Start recording" }).click();
    await expect(citizen.getByText(/Microphone access was denied or unavailable/)).toBeVisible();
  }
  await citizen
    .getByLabel("Editable transcript")
    .fill("I received repeated unwanted messages. This synthetic report is for testing.");
  await citizen.getByRole("button", { name: "Continue to report" }).click();
  await citizen.getByLabel("Category").selectOption("Cyber harassment");
  await citizen.getByLabel("Title").fill("Repeated synthetic messages");
  await citizen.getByLabel("Location", { exact: true }).fill("Indiranagar, Bengaluru");
  await citizen.getByLabel("Evidence files (optional)").setInputFiles({
    name: "synthetic.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Synthetic evidence"),
  });
  await citizen.getByRole("button", { name: "Review report" }).click();
  await expect(citizen.getByText("synthetic.txt", { exact: true })).toBeVisible();
  await citizen.getByRole("checkbox", { name: /consent to submitting/ }).check();
  await citizen.getByRole("button", { name: "Submit report" }).click();
  await expect(citizen.getByRole("heading", { name: "Repeated synthetic messages" })).toBeVisible();
  const reportUrl = citizen.url();
  const reference = reportUrl.split("/").at(-1);
  expect(reference).toMatch(/^NS-SF-/);
  await citizen.reload();
  await expect(citizen.getByRole("heading", { name: "Repeated synthetic messages" })).toBeVisible();

  await signIn(reviewer, "administrator@example.test", true);
  await reviewer.getByRole("link", { name: "Safety incidents" }).click();
  await reviewer.getByRole("link", { name: /Repeated synthetic messages/ }).click();
  await reviewer.getByRole("button", { name: "Open attachment" }).click();
  await expect(reviewer.getByRole("link", { name: "Download" })).toBeVisible();
  await reviewer.getByLabel("Assignee").selectOption({ label: "Demo Reviewer" });
  await reviewer.getByLabel("Assignment reason").fill("Assigning the synthetic incident");
  await reviewer.getByRole("button", { name: "Assign", exact: true }).click();
  await expect(
    reviewer.getByText("Assigning the synthetic incident", { exact: true }),
  ).toBeVisible();
  await signIn(reviewer, "reviewer@example.test", true);
  await reviewer.goto("/admin/incidents/" + reference);
  await reviewer.getByLabel("New status").selectOption("In Progress");
  await reviewer.getByLabel("Citizen-visible reason").fill("Synthetic reviewer update");
  await reviewer.getByRole("button", { name: "Update status" }).click();
  await expect(citizen.getByText("Synthetic reviewer update", { exact: true })).toBeVisible({
    timeout: 16000,
  });

  await citizen.goto("/report/civic");
  await citizen.getByLabel("Category").selectOption("Potholes");
  await citizen.getByLabel("Title").fill("Synthetic pothole");
  await citizen.getByLabel("Description").fill("A synthetic road concern in the Bengaluru demo.");
  await citizen.getByLabel("Location", { exact: true }).fill("Bengaluru");
  await citizen.getByRole("button", { name: "Review report" }).click();
  await citizen.getByRole("checkbox", { name: /consent to submitting/ }).check();
  await citizen.getByRole("button", { name: "Submit report" }).click();
  await expect(citizen.getByRole("heading", { name: "Synthetic pothole" })).toBeVisible();
  const civicRef = citizen.url().split("/").at(-1);
  await signIn(reviewer, "administrator@example.test", true);
  await reviewer.goto("/admin/civic/" + civicRef);
  await reviewer
    .getByRole("combobox", { name: /Department/ })
    .selectOption({ label: "Road maintenance" });
  await reviewer.getByLabel("Assignment reason").fill("Assign to road maintenance");
  await reviewer.getByRole("button", { name: "Assign", exact: true }).click();
  await expect(reviewer.getByText("Assign to road maintenance", { exact: true })).toBeVisible();

  await citizen.goto("/sos");
  await citizen.getByRole("checkbox", { name: "Synthetic Contact" }).check();
  await citizen.getByRole("button", { name: "Hold to start SOS" }).focus();
  await citizen.keyboard.press("Enter");
  await citizen.getByRole("button", { name: "Cancel SOS" }).click();
  await expect(citizen.getByRole("button", { name: "Confirm activation" })).toHaveCount(0);
  const hold = citizen.getByRole("button", { name: "Hold to start SOS" });
  await hold.hover();
  await citizen.mouse.down();
  await expect(citizen.getByRole("button", { name: "Cancel SOS" })).toBeVisible();
  await citizen.mouse.up();
  await citizen.getByRole("button", { name: "Confirm activation" }).click();
  await expect(citizen.getByRole("heading", { name: "Session active" })).toBeVisible();
  await reviewer.goto("/admin/sos");
  await expect(reviewer.getByText("active · Delivery simulated")).toBeVisible();
  await citizen.getByRole("button", { name: "End session" }).click();
  await expect(citizen.getByRole("heading", { name: "Session ended" })).toBeVisible();

  await citizen.goto("/settings");
  await citizen.getByLabel("Appearance").selectOption("dark");
  await expect(citizen.locator("html")).toHaveClass("dark");
  for (const width of [360, 430]) {
    await citizen.setViewportSize({ width, height: 844 });
    await expect(citizen.getByRole("navigation", { name: "Primary navigation" })).toBeVisible();
    expect(await citizen.locator("html").evaluate((element) => element.scrollWidth)).toBe(width);
  }
  await citizen.goto("/profile");
  await citizen.getByRole("button", { name: "Sign out" }).click();
  await expect(citizen).toHaveURL(/\/login$/);
  await signIn(citizen, email);
  await citizen.goto(reportUrl);
  await expect(citizen.getByText("Synthetic reviewer update", { exact: true })).toBeVisible();
  await citizen.goto("/contacts");
  await expect(citizen.getByText("Synthetic Contact", { exact: true })).toBeVisible();
  await citizen.goto("/sos/active");
  await expect(citizen.getByRole("heading", { name: "Session ended" })).toBeVisible();
  await citizenContext.setOffline(true);
  await expect(citizen.getByRole("status").filter({ hasText: "Offline" })).toBeVisible();
  await citizenContext.close();
  await reviewerContext.close();
});
