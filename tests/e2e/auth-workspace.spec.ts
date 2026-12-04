import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

const authEmulatorUrl = `http://127.0.0.1:${process.env.VITE_FIREBASE_AUTH_EMULATOR_PORT || "9099"}`;

test("authentication entry point is available", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: /your work matters/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: /welcome back|connect firebase to continue/i })).toBeVisible();
});

test("authentication entry point remains usable at a mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  await expect(page.getByRole("heading", { name: /your work matters/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: /welcome back|connect firebase to continue/i })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test("productivity records save, aggregate, restore, and export real data", async ({ page }) => {
  const email = `productivity-${Date.now()}@example.test`;
  await page.goto("/");
  await page.getByRole("button", { name: /create an account/i }).click();
  await page.getByLabel("Name").fill("Productivity Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("correct-horse-42");
  await page.getByLabel("Confirm password").fill("correct-horse-42");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: /verify your email/i })).toBeVisible();

  const inboxResponse = await page.request.get(
    `${authEmulatorUrl}/emulator/v1/projects/demo-internshipos/oobCodes`
  );
  expect(inboxResponse.ok()).toBe(true);
  const inbox = await inboxResponse.json() as { oobCodes: Array<{ email: string; oobCode: string; requestType: string }> };
  const verificationCode = inbox.oobCodes.find((item) => item.email === email && item.requestType === "VERIFY_EMAIL")?.oobCode;
  expect(verificationCode).toBeTruthy();
  const verificationResponse = await page.request.post(
    `${authEmulatorUrl}/identitytoolkit.googleapis.com/v1/accounts:update?key=fake-api-key`,
    { data: { oobCode: verificationCode } }
  );
  expect(verificationResponse.ok()).toBe(true);
  await page.getByRole("button", { name: /i verified my email/i }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/productivity/dashboard");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Create your first internship" })).toBeVisible();
  await page.getByRole("link", { name: "Create an internship" }).click();
  await expect(page).toHaveURL(/\/internships(?:#.*)?$/);
  await expect(page.getByRole("button", { name: "Add internship" })).toBeVisible();
  await page.getByRole("button", { name: "Add internship" }).click();
  await page.getByLabel("Company", { exact: true }).fill("Productivity Studio");
  await page.getByLabel("Position").fill("Software Intern");
  await page.getByLabel("Start date").fill("2024-01-01");
  await page.getByLabel("Expected end date").fill("2035-12-31");
  await page.getByRole("button", { name: "Save internship" }).click();
  const internship = page.getByRole("article").filter({ hasText: "Software Intern" });
  await expect(internship).toBeVisible();
  const sidebar = page.locator("aside");
  await expect(sidebar.getByText("Upcoming internship", { exact: true })).toBeVisible();
  await expect(sidebar.getByText("Software Intern · Productivity Studio", { exact: true })).toBeVisible();
  await expect(sidebar).toHaveCSS("width", "256px");
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect(sidebar).toHaveCSS("width", "72px");
  await page.getByRole("button", { name: "Expand sidebar" }).click();
  await expect(sidebar).toHaveCSS("width", "256px");
  const primaryNavigation = page.getByRole("navigation", { name: "Primary navigation" });
  const expectedNavigationOrder = ["My Internship", "Dashboard", "Daily journal", "Tasks", "Attendance", "Notifications"];
  await expect(primaryNavigation.locator("a")).toHaveCount(expectedNavigationOrder.length);
  await expect.poll(() => primaryNavigation.locator("a").evaluateAll((links) => links.map((link) => link.getAttribute("aria-label")))).toEqual(expectedNavigationOrder);
  await expect(primaryNavigation.getByRole("link", { name: "My Internship" })).toHaveAttribute("aria-current", "page");
  const workspaceOverview = page.getByRole("region", { name: "Workspace overview" });
  await expect(workspaceOverview.locator(":scope > div")).toHaveCount(4);
  await page.setViewportSize({ width: 1280, height: 720 });
  expect(await workspaceOverview.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").length)).toBe(4);
  await page.setViewportSize({ width: 900, height: 720 });
  expect(await workspaceOverview.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").length)).toBe(2);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await workspaceOverview.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").length)).toBe(1);
  await page.setViewportSize({ width: 1280, height: 720 });
  await internship.getByRole("button", { name: "Start internship" }).click();
  await expect(internship.getByText("Active")).toBeVisible();
  await expect(sidebar.getByText("Active internship", { exact: true })).toBeVisible();

  await page.goto("/dashboard");
  await expect(page.locator("aside")).toHaveCSS("width", "256px");
  await expect(sidebar.getByText("Active internship", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "My account and internship settings" })).toBeVisible();
  const dashboardNavigation = page.getByRole("navigation", { name: "Primary navigation" });
  await expect(dashboardNavigation.locator("a")).toHaveCount(expectedNavigationOrder.length);
  await expect.poll(() => dashboardNavigation.locator("a").evaluateAll((links) => links.map((link) => link.getAttribute("aria-label")))).toEqual(expectedNavigationOrder);
  await expect(dashboardNavigation.getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Your activity, day by day" })).toBeVisible();
  await expect(page.getByText("Your activity story starts here")).toBeVisible();

  await page.getByRole("link", { name: "Tasks", exact: true }).click();
  await expect(page).toHaveURL(/\/tasks$/);
  await page.getByLabel("Task title").fill("Automated task");
  await page.getByLabel("Category").fill("Quality");
  await page.getByRole("button", { name: "Create task" }).click();
  await expect(page.getByRole("heading", { name: "Automated task" })).toBeVisible();

  await page.getByRole("link", { name: "Daily journal", exact: true }).click();
  await expect(page).toHaveURL(/\/journal$/);
  await page.getByLabel("Reflection").fill("Captured a useful learning.");
  await page.getByRole("button", { name: "Save journal" }).click();
  await expect(page.getByText("Revision 1")).toBeVisible();
  await page.getByLabel("Title").fill("Automated activity");
  await page.getByLabel("Linked task").selectOption({ label: "Automated task" });
  await page.getByLabel("Start").fill("09:00");
  await page.getByRole("textbox", { name: "End", exact: true }).fill("09:30");
  await page.getByRole("button", { name: "Add activity" }).click();
  await expect(page.getByRole("heading", { name: "Automated activity" })).toBeVisible();

  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  const activityChart = page.getByTestId("activity-chart");
  await expect(activityChart).toBeVisible();
  await expect(activityChart.locator('rect[data-activity-category="development"]')).toHaveCount(1);
  await page.getByRole("button", { name: "30 days" }).click();
  await expect(page.getByRole("button", { name: "30 days" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Activity time · 30 days")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileLayout = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    overflowing: Array.from(document.querySelectorAll("body *"))
      .map((element) => {
        const bounds = element.getBoundingClientRect();
        return { tag: element.tagName, className: String(element.className), left: bounds.left, right: bounds.right };
      })
      .filter((element) => element.left < -1 || element.right > document.documentElement.clientWidth + 1)
      .slice(0, 8)
  }));
  expect(mobileLayout.scrollWidth, JSON.stringify(mobileLayout.overflowing)).toBeLessThanOrEqual(mobileLayout.clientWidth);
  await page.setViewportSize({ width: 1280, height: 720 });

  await page.getByRole("link", { name: "Tasks", exact: true }).click();
  await expect(page).toHaveURL(/\/tasks$/);
  await expect(page.getByText("Task time · last 7 days: 30m")).toBeVisible();
  await page.getByRole("link", { name: "Daily journal", exact: true }).click();
  await expect(page).toHaveURL(/\/journal$/);
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("heading", { name: "Recently removed activities" })).toBeVisible();
  await page.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByRole("heading", { name: "Automated activity" })).toBeVisible();

  await page.getByRole("link", { name: "Attendance", exact: true }).click();
  await expect(page).toHaveURL(/\/attendance$/);
  await page.getByLabel("Note").fill("Attendance note");
  await page.getByRole("button", { name: "Save day record" }).click();
  await expect(page.getByRole("button", { name: "Save day record" })).toBeEnabled();
  await page.getByLabel("Note").fill("Corrected attendance note");
  await page.getByLabel("Correction reason (required when editing)").fill("Clarified the workday");
  await page.getByRole("button", { name: "Save day record" }).click();
  await expect(page.getByRole("button", { name: "Save day record" })).toBeEnabled();

  await page.goto("/internships");
  await page.getByRole("button", { name: "Open profile menu" }).click();
  await page.getByRole("button", { name: "Profile settings" }).click();
  await page.getByRole("button", { name: "Delete account" }).click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download account data" }).click();
  const exportDownload = await downloadPromise;
  const exportedData = JSON.parse(await readFile(await exportDownload.path(), "utf8")) as {
    internships?: Array<{
      dailyLogs?: Array<{ data: { reflection?: string } }>;
      activities?: Array<{ data: { title?: string; taskId?: string | null } }>;
      tasks?: Array<{ data: { title?: string } }>;
      attendanceDays?: Array<{ revisions: Array<{ data: { reason?: string } }> }>;
    }>;
  };
  const exportedInternship = exportedData.internships?.[0];
  expect(exportedInternship?.dailyLogs?.some((log) => log.data.reflection === "Captured a useful learning.")).toBe(true);
  expect(exportedInternship?.activities?.some((activity) =>
    activity.data.title === "Automated activity" && Boolean(activity.data.taskId)
  )).toBe(true);
  expect(exportedInternship?.tasks?.some((task) => task.data.title === "Automated task")).toBe(true);
  expect(exportedInternship?.attendanceDays?.some((day) =>
    day.revisions.some((revision) => revision.data.reason === "Clarified the workday")
  )).toBe(true);
});

test("theme choice persists and system mode follows the browser preference", async ({ page }) => {
  await page.goto("/");
  const root = page.locator("html");

  await expect(root).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Dark theme" }).first().click();
  await expect(root).toHaveAttribute("data-theme-mode", "dark");
  await expect(root).toHaveAttribute("data-theme", "dark");
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor))
    .toBe("rgb(14, 21, 33)");
  await expect.poll(() => page.locator('section[aria-labelledby="auth-title"]')
    .evaluate((element) => getComputedStyle(element).backgroundColor))
    .toBe("rgb(21, 31, 44)");
  await expect.poll(() => page.getByRole("button", { name: "Sign in" })
    .evaluate((element) => getComputedStyle(element).backgroundColor))
    .toBe("rgb(145, 182, 235)");
  await expect.poll(() => page.getByRole("button", { name: "Sign in" })
    .evaluate((element) => getComputedStyle(element).color))
    .toBe("rgb(16, 32, 51)");

  await page.reload();
  await expect(root).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "System theme" }).first().click();
  await expect(root).toHaveAttribute("data-theme-mode", "system");
  const systemTheme = await page.evaluate(() =>
    window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
  );
  await expect(root).toHaveAttribute("data-theme", systemTheme);

  const changedSystemTheme = systemTheme === "dark" ? "light" : "dark";
  await page.emulateMedia({ colorScheme: changedSystemTheme });
  await expect(root).toHaveAttribute("data-theme", changedSystemTheme);

  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Light theme" }).first().click();
  await expect(root).toHaveAttribute("data-theme", "light");
  await expect(page.locator(".theme-reveal-overlay")).toHaveCount(0);
});

test("verified account supports internship lifecycle, export, and secure deletion", async ({ page }) => {
  const email = `intern-${Date.now()}@example.test`;
  await page.goto("/");
  await page.getByRole("button", { name: /create an account/i }).click();
  await page.getByLabel("Name").fill("Test Intern");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("correct-horse-42");
  await page.getByLabel("Confirm password").fill("correct-horse-42");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: /verify your email/i })).toBeVisible();

  const inboxResponse = await page.request.get(
    `${authEmulatorUrl}/emulator/v1/projects/demo-internshipos/oobCodes`
  );
  expect(inboxResponse.ok()).toBe(true);
  const inbox = await inboxResponse.json() as { oobCodes: Array<{ email: string; oobCode: string; requestType: string }> };
  const verificationCode = inbox.oobCodes.find((item) => item.email === email && item.requestType === "VERIFY_EMAIL")?.oobCode;
  expect(verificationCode).toBeTruthy();

  const verificationResponse = await page.request.post(
    `${authEmulatorUrl}/identitytoolkit.googleapis.com/v1/accounts:update?key=fake-api-key`,
    { data: { oobCode: verificationCode } }
  );
  expect(verificationResponse.ok()).toBe(true);
  await page.getByRole("button", { name: /i verified my email/i }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/internships");
  await expect(page.getByRole("heading", { name: /welcome, test intern/i })).toBeVisible();
  await page.getByRole("button", { name: "Open profile menu" }).click();
  await expect(page.getByRole("button", { name: "Profile settings" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await page.getByRole("button", { name: "Close profile menu" }).click();

  const collapseSidebar = page.getByRole("button", { name: "Collapse sidebar" });
  await expect(collapseSidebar).toBeVisible();
  await collapseSidebar.click();
  await expect(page.getByRole("button", { name: "Expand sidebar" })).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("button", { name: "Expand sidebar" }).click();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("navigation", { name: "Mobile navigation" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 720 });

  await page.getByRole("button", { name: "Add internship" }).click();
  await page.getByLabel("Company", { exact: true }).fill("Example Studio");
  await page.getByLabel("Position").fill("Software Intern");
  await page.getByLabel("Start date").fill("2026-01-01");
  await page.getByLabel("Expected end date").fill("2026-06-30");
  await page.getByRole("button", { name: "Save internship" }).click();
  const internship = page.getByRole("article").filter({ hasText: "Software Intern" });
  await expect(internship.getByText("Example Studio")).toBeVisible();
  await internship.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Company", { exact: true }).fill("Updated Studio");
  const correctionReason = page.getByLabel("Reason for this correction");
  await page.getByRole("button", { name: "Save internship" }).click();
  await expect(page.getByRole("alert")).toHaveText("Add a short reason for this internship correction.");
  await expect(correctionReason).toHaveAttribute("aria-invalid", "true");
  await correctionReason.fill("Corrected company name");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByRole("button", { name: "Save internship" }).click();
  const updatedInternship = page.getByRole("article").filter({ hasText: "Updated Studio" });
  await expect(updatedInternship).toBeVisible();
  await updatedInternship.getByRole("button", { name: "Start internship" }).click();
  await expect(updatedInternship.getByText("Active")).toBeVisible();
  await updatedInternship.getByRole("button", { name: "Complete" }).click();
  await expect(updatedInternship.getByText("Completed")).toBeVisible();
  const unreadNotificationBell = page.getByRole("link", { name: /notifications, 2 unread/i });
  await expect(unreadNotificationBell).toBeVisible({ timeout: 15_000 });
  await page.getByRole("link", { name: "Notifications", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Notification Center" })).toBeVisible();
  await expect(primaryNavigation.locator("a").evaluateAll((links) => links.map((link) => link.getAttribute("aria-label")))).resolves.toEqual(expectedNavigationOrder);
  await expect(primaryNavigation.getByRole("link", { name: "Notifications" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("navigation", { name: "Notification pages" }).getByRole("link", { name: "Center" })).toHaveAttribute("aria-current", "page");
  await expect(page.locator("aside")).toHaveCSS("width", "256px");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  const completedNotification = page.getByRole("article").filter({ hasText: "Internship completed" });
  const startedNotification = page.getByRole("article").filter({ hasText: "Internship started" });
  await expect(completedNotification).toBeVisible();
  await expect(startedNotification).toBeVisible();
  await page.getByRole("tab", { name: "Important" }).click();
  await expect(page.getByRole("article").filter({ hasText: "Internship completed" })).toBeVisible();
  await page.getByRole("tab", { name: "Unread" }).click();
  await expect(page.getByRole("article").filter({ hasText: "Internship started" })).toBeVisible();
  await completedNotification.getByRole("button", { name: /mark read/i }).click();
  await expect(page.getByRole("link", { name: /notifications, 1 unread/i })).toBeVisible();
  await page.getByRole("tab", { name: "Read", exact: true }).click();
  await expect(page.getByRole("article").filter({ hasText: "Internship completed" })).toBeVisible();
  await page.getByRole("tab", { name: "Unread" }).click();
  await startedNotification.getByRole("button", { name: /archive/i }).click();
  await expect(page.getByRole("link", { name: "Notifications" })).toBeVisible();
  await page.getByRole("tab", { name: "Archived" }).click();
  await expect(page.getByRole("article").filter({ hasText: "Internship started" })).toBeVisible();
  await page.getByRole("link", { name: "Preferences", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Notification Preferences" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Notification pages" }).getByRole("link", { name: "Preferences" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("checkbox", { name: "Email not configured" })).toBeDisabled();
  await expect(page.getByRole("checkbox", { name: "Browser push not configured" })).toBeDisabled();
  await page.getByRole("checkbox", { name: "Tasks and deadlines" }).uncheck();
  await page.getByRole("textbox", { name: "Timezone" }).fill("America/Los_Angeles");
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByRole("status")).toContainText("Preferences saved.");
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "Tasks and deadlines" })).not.toBeChecked();
  await expect(page.getByRole("textbox", { name: "Timezone" })).toHaveValue("America/Los_Angeles");
  await page.goto("/internships");
  await expect(page.getByRole("heading", { name: /welcome, test intern/i })).toBeVisible();
  await page.getByRole("button", { name: "Add internship" }).click();
  await page.getByLabel("Company", { exact: true }).fill("Second Studio");
  await page.getByLabel("Position").fill("Analyst Intern");
  await page.getByLabel("Start date").fill("2026-02-01");
  await page.getByLabel("Expected end date").fill("2026-07-30");
  await page.getByRole("button", { name: "Save internship" }).click();
  const secondInternship = page.getByRole("article").filter({ hasText: "Analyst Intern" });
  await secondInternship.getByRole("button", { name: "Start internship" }).click();
  const secondUnreadBell = page.getByRole("link", { name: /notifications, 1 unread/i });
  await expect(secondUnreadBell).toBeVisible({ timeout: 15_000 });
  await secondUnreadBell.click();
  const secondStartedNotification = page.getByRole("article").filter({ hasText: "Second Studio" });
  await expect(secondStartedNotification).toBeVisible();
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(secondStartedNotification.getByText("Unread", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Notifications" })).toBeVisible();
  await page.goto("/internships");
  await secondInternship.getByRole("button", { name: "Complete" }).click();
  await expect(secondInternship.getByText("Completed")).toBeVisible();
  const secondCompletedBell = page.getByRole("link", { name: /notifications, 1 unread/i });
  await expect(secondCompletedBell).toBeVisible({ timeout: 15_000 });
  await secondCompletedBell.click();
  const secondCompletedNotification = page.getByRole("article")
    .filter({ hasText: "Internship completed" })
    .filter({ hasText: "Second Studio" });
  await expect(secondCompletedNotification).toBeVisible();
  await secondCompletedNotification.getByRole("button", { name: /mark read/i }).click();
  await expect(secondCompletedNotification.getByText("Unread", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Notifications" })).toBeVisible();
  await page.goto("/internships");
  await page.getByRole("button", { name: "Add internship" }).click();
  await page.getByLabel("Company", { exact: true }).fill("Third Studio");
  await page.getByLabel("Position").fill("Design Intern");
  await page.getByLabel("Start date").fill("2026-03-01");
  await page.getByLabel("Expected end date").fill("2026-08-30");
  await page.getByRole("button", { name: "Save internship" }).click();
  const thirdInternship = page.getByRole("article").filter({ hasText: "Design Intern" });
  await thirdInternship.getByRole("button", { name: "Start internship" }).click();
  const thirdUnreadBell = page.getByRole("link", { name: /notifications, 1 unread/i });
  await expect(thirdUnreadBell).toBeVisible({ timeout: 15_000 });
  await thirdUnreadBell.click();
  const thirdStartedNotification = page.getByRole("article").filter({ hasText: "Third Studio" });
  await expect(thirdStartedNotification).toBeVisible();
  page.once("dialog", (dialog) => void dialog.accept());
  await thirdStartedNotification.getByRole("button", { name: /delete/i }).click();
  await expect(page.getByRole("link", { name: "Notifications" })).toBeVisible();
  await page.goto("/internships");
  await expect(page.getByRole("heading", { name: /welcome, test intern/i })).toBeVisible();

  await page.getByRole("button", { name: "Open profile menu" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("correct-horse-42");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/internships");
  await expect(page.getByRole("heading", { name: /welcome, test intern/i })).toBeVisible();

  await page.getByRole("button", { name: "Open profile menu" }).click();
  await page.getByRole("button", { name: "Profile settings" }).click();
  await page.getByRole("button", { name: "Delete account" }).click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download account data" }).click();
  const exportDownload = await downloadPromise;
  expect(exportDownload.suggestedFilename()).toMatch(/^internshipos-data-\d{4}-\d{2}-\d{2}\.json$/);
  const exportedData = JSON.parse(await readFile(await exportDownload.path(), "utf8")) as {
    notifications?: unknown[];
    notificationPreferences?: Record<string, unknown> | null;
  };
  expect(exportedData.notifications).toHaveLength(4);
  expect(exportedData.notificationPreferences).not.toBeNull();

  await page.getByLabel("Current password").fill("correct-horse-42");
  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await page.getByRole("button", { name: "Delete permanently" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible({ timeout: 15_000 });
  await page.getByLabel("Email").fill(email);
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("correct-horse-42");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toContainText(/email or password is incorrect/i);
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
});
