import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

const authEmulatorUrl = `http://127.0.0.1:${process.env.VITE_FIREBASE_AUTH_EMULATOR_PORT || "9099"}`;

async function getVerificationCode(page: import("@playwright/test").Page, email: string): Promise<string> {
  let verificationCode: string | undefined;
  await expect.poll(async () => {
    const response = await page.request.get(
      `${authEmulatorUrl}/emulator/v1/projects/demo-internshipos/oobCodes`
    );
    if (!response.ok()) return "";
    const inbox = await response.json() as {
      oobCodes: Array<{ email: string; oobCode: string; requestType: string }>;
    };
    verificationCode = inbox.oobCodes.find(
      (item) => item.email === email && item.requestType === "VERIFY_EMAIL"
    )?.oobCode;
    return verificationCode ?? "";
  }, { timeout: 15_000 }).toBeTruthy();
  if (!verificationCode) throw new Error("The Auth emulator did not issue an email verification code.");
  return verificationCode;
}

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

test("authentication and legal screens remain within common viewport sizes", async ({ page }) => {
  const viewports = [
    { width: 1440, height: 900 },
    { width: 1024, height: 768 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
    { width: 320, height: 568 }
  ];

  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /your work matters/i })).toBeVisible();
    expect(await page.evaluate(() =>
      document.documentElement.scrollWidth <= document.documentElement.clientWidth
    ), `login overflow at ${viewport.width}px`).toBe(true);

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    expect(await page.evaluate(() =>
      document.documentElement.scrollWidth <= document.documentElement.clientWidth
    ), `login footer overflow at ${viewport.width}px`).toBe(true);

    await page.getByRole("button", { name: "Create an account" }).click();
    await expect(page.getByRole("heading", { name: /start your next chapter/i })).toBeVisible();
    expect(await page.evaluate(() =>
      document.documentElement.scrollWidth <= document.documentElement.clientWidth
    ), `registration overflow at ${viewport.width}px`).toBe(true);

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(page.getByRole("button", { name: "Create account" })).toBeAttached();
    expect(await page.evaluate(() =>
      document.documentElement.scrollWidth <= document.documentElement.clientWidth
    ), `registration footer overflow at ${viewport.width}px`).toBe(true);

    await page.goto("/legal/terms");
    await expect(page.getByRole("heading", { name: "Terms of Service" })).toBeVisible();
    expect(await page.evaluate(() =>
      document.documentElement.scrollWidth <= document.documentElement.clientWidth
    ), `legal overflow at ${viewport.width}px`).toBe(true);

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(page.getByRole("navigation", { name: "All legal documents" })).toBeVisible();
    expect(await page.evaluate(() =>
      document.documentElement.scrollWidth <= document.documentElement.clientWidth
    ), `legal footer overflow at ${viewport.width}px`).toBe(true);
  }
});

test("productivity records save, aggregate, restore, and export real data", async ({ page }) => {
  test.setTimeout(120_000);
  const email = `productivity-${Date.now()}@example.test`;
  await page.goto("/");
  await page.getByRole("button", { name: /create an account/i }).click();
  await page.getByLabel("Name").fill("Productivity Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("correct-horse-42");
  await page.getByLabel("Confirm password").fill("correct-horse-42");
  await page.getByLabel("I agree to the Terms of Service.").check();
  await page.getByLabel("I acknowledge the Privacy Policy.").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: /verify your email/i })).toBeVisible();

  const verificationCode = await getVerificationCode(page, email);
  const verificationResponse = await page.request.post(
    `${authEmulatorUrl}/identitytoolkit.googleapis.com/v1/accounts:update?key=fake-api-key`,
    { data: { oobCode: verificationCode } }
  );
  expect(verificationResponse.ok()).toBe(true);
  await page.getByRole("button", { name: /i verified my email/i }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByRole("button", { name: "Get started" }).click();
  await expect(page.getByLabel("Your name")).toHaveValue("Productivity Tester");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("radio", { name: /skip for now/i }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Finish setup" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/productivity/dashboard");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Create your first internship" })).toBeVisible();
  await page.getByRole("link", { name: "Create an internship" }).click();
  await expect(page).toHaveURL(/\/internships(?:#.*)?$/);
  await expect(page.getByRole("button", { name: "Add your first internship" })).toBeVisible();
  await page.getByRole("button", { name: "Add your first internship" }).click();
  await page.getByLabel("Company", { exact: true }).fill("Productivity Studio");
  await page.getByLabel("Position", { exact: true }).fill("Software Intern");
  await page.getByLabel("Start date").fill("2024-01-01");
  await page.getByLabel("Expected end date", { exact: true }).fill("2035-12-31");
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
  const expectedNavigationOrder = ["My Internship", "Dashboard", "Daily journal", "Tasks", "Goals & Milestones", "Calendar", "Skills & Learning", "Attendance", "Reports", "Knowledge Vault", "Achievements", "Notifications"];
  await expect(primaryNavigation.locator("a")).toHaveCount(expectedNavigationOrder.length);
  await expect.poll(() => primaryNavigation.locator("a").evaluateAll((links) => links.map((link) => link.getAttribute("aria-label")))).toEqual(expectedNavigationOrder);
  await expect(primaryNavigation.getByRole("link", { name: "My Internship" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("region", { name: "Software Intern" })).toBeVisible();
  await internship.getByRole("button", { name: "Start internship" }).click();
  const startConfirmation = page.getByRole("dialog", { name: "Start this internship?" });
  await expect(startConfirmation).toBeVisible();
  await startConfirmation.getByRole("button", { name: "Start internship" }).click();
  await expect(internship.getByText("Active")).toBeVisible();
  await expect(sidebar.getByText("Active internship", { exact: true })).toBeVisible();

  await page.goto("/dashboard");
  await expect(page.locator("aside")).toHaveCSS("width", "256px");
  await expect(sidebar.getByText("Active internship", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open profile menu" })).toBeVisible();
  const dashboardNavigation = page.getByRole("navigation", { name: "Primary navigation" });
  const expectedDashboardNavigationOrder = ["My Internship", "Dashboard", "Daily journal", "Tasks", "Goals & Milestones", "Calendar", "Skills & Learning", "Attendance", "Reports", "Knowledge Vault", "Achievements", "Notifications"];
  await expect(dashboardNavigation.locator("a")).toHaveCount(expectedDashboardNavigationOrder.length);
  await expect.poll(() => dashboardNavigation.locator("a").evaluateAll((links) => links.map((link) => link.getAttribute("aria-label")))).toEqual(expectedDashboardNavigationOrder);
  await expect(dashboardNavigation.getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Internship overview" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Skills tracked/ })).toHaveAttribute("href", "/skills");
  await expect(page.getByText("No entry yet today")).toBeVisible();

  await page.getByRole("link", { name: "Tasks", exact: true }).click();
  await expect(page).toHaveURL(/\/tasks$/);
  await page.getByRole("button", { name: "New task" }).click();
  await page.getByLabel("Task title").fill("Automated task");
  await page.getByRole("textbox", { name: "Category Optional" }).fill("Quality");
  await page.getByRole("button", { name: "Create task" }).click();
  await expect(page.getByRole("button", { name: "Automated task", exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Daily journal", exact: true }).click();
  await expect(page).toHaveURL(/\/journal$/);
  await page.getByLabel("Title", { exact: true }).first().fill("A useful learning day");
  await page.getByRole("textbox", { name: "A few words to remember" }).fill("Captured a useful learning.");
  await page.getByRole("textbox", { name: "Journal", exact: true }).fill("Captured a useful learning.");
  await page.getByRole("button", { name: "Save now" }).click();
  await expect(page.getByText("All changes saved")).toBeVisible();
  await expect(page.getByRole("button", { name: /A useful learning day/ })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Title", { exact: true }).first()).toHaveValue("A useful learning day");
  await expect(page.getByText("A useful learning day", { exact: true })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("This entry was removed.")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByLabel("Title", { exact: true }).first()).toHaveValue("A useful learning day");
  await page.locator("#activity-title").fill("Automated activity");
  await page.getByRole("combobox", { name: "Linked task" }).click();
  await page.getByRole("option", { name: "Automated task" }).click();
  await page.getByLabel("Start").fill("09:00");
  await page.getByRole("textbox", { name: "End", exact: true }).fill("09:30");
  await page.getByRole("button", { name: "Add activity" }).click();
  await expect(page.getByRole("heading", { name: "Automated activity" })).toBeVisible();

  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  const dashboardAnalytics = page.getByRole("region", { name: "Dashboard analytics" });
  await expect(dashboardAnalytics.getByRole("heading", { name: "Hours by day" })).toBeVisible();
  await expect(dashboardAnalytics.getByRole("heading", { name: "Completion trend" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Activity time.*30m/ })).toBeVisible();
  const dashboardDateFilter = page.getByRole("region", { name: "Dashboard date filter" });
  await dashboardDateFilter.getByRole("button", { name: "This month" }).click();
  await expect(dashboardDateFilter.getByRole("button", { name: "This month" })).toHaveAttribute("aria-pressed", "true");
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
  await expect(page.getByText("30m logged", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Daily journal", exact: true }).click();
  await expect(page).toHaveURL(/\/journal$/);
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("heading", { name: "Recently removed activities" })).toBeVisible();
  await page.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByRole("heading", { name: "Automated activity" })).toBeVisible();

  await page.goto("/skills");
  await expect(page.getByRole("heading", { name: "Make your growth visible." })).toBeVisible();
  await page.getByRole("button", { name: "Add skill" }).click();
  const skillDialog = page.getByRole("dialog", { name: "Add a skill" });
  await skillDialog.getByLabel("Skill name").fill("Playwright skill");
  await skillDialog.getByLabel("Why are you at this level?").fill("Used it to validate a real internship workflow.");
  await skillDialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Skill added with an initial self-assessment.");

  await page.getByRole("button", { name: "Log learning" }).click();
  const activityDialog = page.getByRole("dialog", { name: "Log learning activity" });
  await activityDialog.getByLabel("Activity title").fill("Practised the real workflow");
  await activityDialog.getByRole("checkbox", { name: "Playwright skill" }).check();
  await activityDialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Proficiency remains your self-assessment.");
  await page.getByRole("button", { name: "Open Playwright skill skill details" }).click();
  const skillDetails = page.getByRole("dialog", { name: "Playwright skill" });
  await expect(skillDetails.getByText("Beginner", { exact: true })).toBeVisible();

  await skillDetails.getByRole("tab", { name: "Evidence" }).click();
  await skillDetails.getByRole("button", { name: "Link evidence" }).first().click();
  const invalidEvidenceDialog = page.getByRole("dialog", { name: "Link evidence" });
  await invalidEvidenceDialog.getByRole("combobox", { name: "Source type" }).click();
  await page.getByRole("option", { name: "Task", exact: true }).click();
  await invalidEvidenceDialog.getByLabel("Original record ID or URL").fill("missing-task");
  await invalidEvidenceDialog.getByLabel("Evidence title").fill("Unknown task evidence");
  await invalidEvidenceDialog.getByRole("button", { name: "Link evidence" }).click();
  await expect(page.getByRole("alert")).toContainText("not found in this internship");
  await invalidEvidenceDialog.getByRole("button", { name: "Cancel" }).click();

  await skillDetails.getByRole("button", { name: "Link evidence" }).first().click();
  const evidenceDialog = page.getByRole("dialog", { name: "Link evidence" });
  await evidenceDialog.getByRole("combobox", { name: "Source type" }).click();
  await page.getByRole("option", { name: "Certificate" }).click();
  await evidenceDialog.getByLabel("Evidence title").fill("Learning certificate");
  await evidenceDialog.getByLabel("Attachment (optional, max 10 MB)").setInputFiles({
    name: "learning-certificate.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 InternshipOS E2E evidence")
  });
  await evidenceDialog.getByRole("button", { name: "Link evidence" }).click();
  await expect(page.getByRole("status")).toContainText("attachment stored privately");
  const attachmentDownload = page.waitForEvent("download");
  await skillDetails.getByRole("button", { name: "Download learning-certificate.pdf" }).click();
  expect((await attachmentDownload).suggestedFilename()).toBe("learning-certificate.pdf");

  await skillDetails.getByRole("button", { name: "Update assessment" }).click();
  const assessmentDialog = page.getByRole("dialog", { name: "Update self-assessment" });
  await assessmentDialog.getByRole("combobox", { name: "Current level" }).click();
  await page.getByRole("option", { name: "Basic", exact: true }).click();
  await assessmentDialog.getByLabel("Reason for this assessment").fill("Completed the workflow independently.");
  await assessmentDialog.getByRole("button", { name: "Save assessment" }).click();
  await expect(page.getByRole("status")).toContainText("saved to development history");
  await skillDetails.getByRole("tab", { name: "Development history" }).click();
  await expect(skillDetails.getByText("Beginner → Basic")).toBeVisible();
  await skillDetails.getByRole("button", { name: "Close skill details" }).click();

  await page.goto("/goals");
  await expect(page.getByRole("heading", { name: "Make your internship count." })).toBeVisible();
  await page.getByRole("button", { name: "Create goal" }).click();
  const goalDialog = page.getByRole("dialog", { name: "Create a goal" });
  await goalDialog.getByLabel("Goal title").fill("Ship the internship project");
  await goalDialog.getByLabel("Description").fill("Deliver a tested project outcome.");
  await goalDialog.getByLabel("Target date").fill("2099-12-31");
  await goalDialog.getByLabel("Success criteria").fill("Complete a reviewed release");
  await goalDialog.getByRole("button", { name: "Add milestone" }).click();
  await goalDialog.getByLabel("Milestone 1 title").fill("Complete implementation");
  await goalDialog.getByRole("button", { name: "Create goal" }).click();
  const goalDetailsButton = page.getByRole("button", { name: "Open goal details for Ship the internship project" });
  await expect(goalDetailsButton).toBeVisible();
  await goalDetailsButton.click();
  const goalDetails = page.getByRole("dialog", { name: "Ship the internship project" });
  await goalDetails.getByRole("tab", { name: "Milestones" }).click();
  await goalDetails.getByRole("button", { name: /Complete implementation/ }).click();
  await expect(page.getByRole("status")).toContainText("Milestone completed.");

  await goalDetails.getByRole("tab", { name: "Tasks" }).click();
  await goalDetails.getByRole("combobox", { name: "Link an existing task" }).click();
  await page.getByRole("option", { name: "Automated task", exact: true }).click();
  await goalDetails.getByRole("button", { name: "Link task", exact: true }).click();
  const taskLink = goalDetails.getByRole("link", { name: /Automated task/ });
  await expect(taskLink).toBeVisible();
  const taskHref = await taskLink.getAttribute("href");
  expect(taskHref).toContain("taskId=");
  const originalTaskId = new URL(taskHref!, "http://localhost").searchParams.get("taskId");
  expect(originalTaskId).toBeTruthy();

  await goalDetails.getByRole("tab", { name: "Activity" }).click();
  await goalDetails.getByLabel("Accomplishments").fill("Completed the first implementation stage.");
  await goalDetails.getByLabel("Next actions").fill("Request supervisor review.");
  await goalDetails.getByRole("button", { name: "Save check-in" }).click();
  await expect(page.getByRole("status")).toContainText("Progress check-in saved.");

  await goalDetails.getByRole("tab", { name: "Evidence" }).click();
  await goalDetails.getByLabel("Title").fill("Automated task evidence");
  await goalDetails.getByLabel("Source record ID").fill(originalTaskId!);
  await goalDetails.getByRole("button", { name: "Link evidence" }).click();
  await expect(page.getByRole("status")).toContainText("Evidence linked to this goal.");

  await goalDetails.getByRole("tab", { name: "Overview" }).click();
  await goalDetails.getByRole("combobox", { name: "Status" }).click();
  await page.getByRole("option", { name: "Completed", exact: true }).last().click();
  await expect(page.getByRole("status")).toContainText("Goal status changed to completed.");
  await goalDetails.getByRole("button", { name: "Close goal details" }).click();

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
      dailyLogs?: Array<{ data: { summary?: string } }>;
      activities?: Array<{ data: { title?: string; taskId?: string | null } }>;
      tasks?: Array<{ data: { title?: string } }>;
      skills?: Array<{
        data: { name?: string; currentLevel?: number };
        assessments?: Array<{ data: { currentLevel?: number } }>;
        evidence?: Array<{ data: { sourceType?: string; fileName?: string } }>;
      }>;
      learningActivities?: Array<{ data: { title?: string } }>;
      goals?: Array<{
        data: { title?: string };
        milestones?: Array<{ data: { title?: string; status?: string } }>;
        checkIns?: Array<{ data: { accomplishments?: string } }>;
        evidence?: Array<{ data: { title?: string; sourceId?: string } }>;
        activity?: Array<{ data: { type?: string } }>;
      }>;
      attendanceDays?: Array<{ revisions: Array<{ data: { reason?: string } }> }>;
    }>;
  };
  const exportedInternship = exportedData.internships?.[0];
  expect(exportedInternship?.dailyLogs?.some((log) => log.data.summary === "Captured a useful learning.")).toBe(true);
  expect(exportedInternship?.activities?.some((activity) =>
    activity.data.title === "Automated activity" && Boolean(activity.data.taskId)
  )).toBe(true);
  expect(exportedInternship?.tasks?.some((task) => task.data.title === "Automated task")).toBe(true);
  expect(exportedInternship?.skills?.some((skill) =>
    skill.data.name === "Playwright skill"
    && skill.data.currentLevel === 2
    && skill.assessments?.some((assessment) => assessment.data.currentLevel === 2)
    && skill.evidence?.some((evidence) => evidence.data.sourceType === "certificate" && evidence.data.fileName === "learning-certificate.pdf")
  )).toBe(true);
  expect(exportedInternship?.learningActivities?.some((activity) =>
    activity.data.title === "Practised the real workflow"
  )).toBe(true);
  const exportedGoal = exportedInternship?.goals?.find((goal) =>
    goal.data.title === "Ship the internship project"
  );
  expect(exportedGoal?.milestones?.some((item) => item.data.status === "completed")).toBe(true);
  expect(exportedGoal?.checkIns?.some((item) =>
    item.data.accomplishments === "Completed the first implementation stage."
  )).toBe(true);
  expect(exportedGoal?.evidence?.some((item) => item.data.sourceId === originalTaskId)).toBe(true);
  expect(exportedInternship?.attendanceDays?.some((day) =>
    day.revisions.some((revision) => revision.data.reason === "Clarified the workday")
  )).toBe(true);
});

test("theme choice persists and system mode follows the browser preference", async ({ page }) => {
  await page.goto("/");
  const root = page.locator("html");

  await expect(root).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Appearance: Light" }).click();
  await page.getByRole("group", { name: "Choose appearance" }).getByRole("button", { name: "Dark" }).click();
  await expect(root).toHaveAttribute("data-theme-mode", "dark");
  await expect(root).toHaveAttribute("data-theme", "dark");
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor))
    .toBe("rgb(16, 16, 16)");

  await page.reload();
  await expect(root).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Appearance: Dark" }).click();
  await page.getByRole("group", { name: "Choose appearance" }).getByRole("button", { name: "System" }).click();
  await expect(root).toHaveAttribute("data-theme-mode", "system");
  const systemTheme = await page.evaluate(() =>
    window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
  );
  await expect(root).toHaveAttribute("data-theme", systemTheme);

  const changedSystemTheme = systemTheme === "dark" ? "light" : "dark";
  await page.emulateMedia({ colorScheme: changedSystemTheme });
  await expect(root).toHaveAttribute("data-theme", changedSystemTheme);

  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Appearance: System" }).click();
  await page.getByRole("group", { name: "Choose appearance" }).getByRole("button", { name: "Light" }).click();
  await expect(root).toHaveAttribute("data-theme", "light");
  await expect(page.locator(".theme-reveal-overlay")).toHaveCount(0);
});

test("verified account supports internship lifecycle, export, and secure deletion", async ({ page }) => {
  test.setTimeout(120_000);
  const email = `intern-${Date.now()}@example.test`;
  await page.goto("/");
  await page.getByRole("button", { name: /create an account/i }).click();
  await page.getByLabel("Name").fill("Test Intern");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("correct-horse-42");
  await page.getByLabel("Confirm password").fill("correct-horse-42");
  await page.getByLabel("I agree to the Terms of Service.").check();
  await page.getByLabel("I acknowledge the Privacy Policy.").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: /verify your email/i })).toBeVisible();

  const verificationCode = await getVerificationCode(page, email);
  const verificationResponse = await page.request.post(
    `${authEmulatorUrl}/identitytoolkit.googleapis.com/v1/accounts:update?key=fake-api-key`,
    { data: { oobCode: verificationCode } }
  );
  expect(verificationResponse.ok()).toBe(true);
  await page.getByRole("button", { name: /i verified my email/i }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByRole("button", { name: "Get started" }).click();
  await expect(page.getByLabel("Your name")).toHaveValue("Test Intern");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("radio", { name: /skip for now/i }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Finish setup" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/internships");
  await expect(page.getByRole("heading", { name: "My Internship", exact: true })).toBeVisible();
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

  await page.getByRole("button", { name: "Add your first internship" }).click();
  await page.getByLabel("Company", { exact: true }).fill("Example Studio");
  await page.getByLabel("Position", { exact: true }).fill("Software Intern");
  await page.getByLabel("Start date").fill("2026-01-01");
  await page.getByLabel("Expected end date", { exact: true }).fill("2026-06-30");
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
  const startConfirmation = page.getByRole("dialog", { name: "Start this internship?" });
  await expect(startConfirmation).toBeVisible();
  await startConfirmation.getByRole("button", { name: "Start internship" }).click();
  await expect(updatedInternship.getByText("Active")).toBeVisible();
  await updatedInternship.getByRole("button", { name: "Complete" }).click();
  const completionDialog = page.getByRole("dialog", { name: "Complete this internship?" });
  await expect(completionDialog).toBeVisible();
  await completionDialog.getByLabel("A short reflection or outcome").fill("Completed the internship and achieved the planned learning outcomes.");
  await completionDialog.getByRole("button", { name: "Complete internship" }).click();
  await expect(updatedInternship.getByText("Completed")).toBeVisible();
  const unreadNotificationBell = page.getByRole("link", { name: /notifications, 2 unread/i });
  await expect(unreadNotificationBell).toBeVisible({ timeout: 15_000 });
  await page.getByRole("link", { name: "Notifications", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Notification Center" })).toBeVisible();
  const primaryNavigation = page.getByRole("navigation", { name: "Primary navigation" });
  const expectedNavigationOrder = ["My Internship", "Dashboard", "Daily journal", "Tasks", "Goals & Milestones", "Calendar", "Skills & Learning", "Attendance", "Reports", "Knowledge Vault", "Achievements", "Notifications"];
  await expect(primaryNavigation.locator("a").evaluateAll((links) => links.map((link) => link.getAttribute("aria-label")))).resolves.toEqual(expectedNavigationOrder);
  await expect(primaryNavigation.getByRole("link", { name: "Notifications", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("navigation", { name: "Notification pages" }).getByRole("link", { name: "Center" })).toHaveAttribute("aria-current", "page");
  await expect(page.locator("aside")).toHaveCSS("width", "256px");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  const completedNotification = page.getByRole("article").filter({ hasText: "Internship completed" });
  const startedNotification = page.getByRole("article").filter({ hasText: "Internship started" });
  await expect(completedNotification).toBeVisible();
  await expect(startedNotification).toBeVisible();
  await page.getByRole("button", { name: "Important", exact: true }).click();
  await expect(page.getByRole("article").filter({ hasText: "Internship completed" })).toBeVisible();
  await page.getByRole("button", { name: "Unread", exact: true }).click();
  await expect(page.getByRole("article").filter({ hasText: "Internship started" })).toBeVisible();
  await completedNotification.getByRole("button", { name: /mark read/i }).click();
  await expect(page.getByRole("link", { name: /notifications, 1 unread/i })).toBeVisible();
  await page.getByRole("button", { name: "Read", exact: true }).click();
  await expect(page.getByRole("article").filter({ hasText: "Internship completed" })).toBeVisible();
  await page.getByRole("button", { name: "Unread", exact: true }).click();
  await startedNotification.getByRole("button", { name: /archive/i }).click();
  await expect(primaryNavigation.getByRole("link", { name: "Notifications", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Archived", exact: true }).click();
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
  await expect(page.getByRole("heading", { name: "My Internship", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Add internship" }).click();
  await page.getByLabel("Company", { exact: true }).fill("Second Studio");
  await page.getByLabel("Position", { exact: true }).fill("Analyst Intern");
  await page.getByLabel("Start date").fill("2026-02-01");
  await page.getByLabel("Expected end date", { exact: true }).fill("2026-07-30");
  await page.getByRole("button", { name: "Save internship" }).click();
  const secondInternship = page.getByRole("article").filter({ hasText: "Analyst Intern" });
  await secondInternship.getByRole("button", { name: "Start internship" }).click();
  const secondStartConfirmation = page.getByRole("dialog", { name: "Start this internship?" });
  await expect(secondStartConfirmation).toBeVisible();
  await secondStartConfirmation.getByRole("button", { name: "Start internship" }).click();
  const secondUnreadBell = page.getByRole("link", { name: /notifications, 1 unread/i });
  await expect(secondUnreadBell).toBeVisible({ timeout: 15_000 });
  await secondUnreadBell.click();
  const secondStartedNotification = page.getByRole("article").filter({ hasText: "Second Studio" });
  await expect(secondStartedNotification).toBeVisible();
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(secondStartedNotification.getByText("Unread", { exact: true })).toHaveCount(0);
  await expect(primaryNavigation.getByRole("link", { name: "Notifications", exact: true })).toBeVisible();
  await page.goto("/internships");
  await secondInternship.getByRole("button", { name: "Complete" }).click();
  const secondCompletionDialog = page.getByRole("dialog", { name: "Complete this internship?" });
  await expect(secondCompletionDialog).toBeVisible();
  await secondCompletionDialog.getByLabel("A short reflection or outcome").fill("Finished the second internship placement with a documented outcome.");
  await secondCompletionDialog.getByRole("button", { name: "Complete internship" }).click();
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
  await expect(primaryNavigation.getByRole("link", { name: "Notifications", exact: true })).toBeVisible();
  await page.goto("/internships");
  await page.getByRole("button", { name: "Add internship" }).click();
  await page.getByLabel("Company", { exact: true }).fill("Third Studio");
  await page.getByLabel("Position", { exact: true }).fill("Design Intern");
  await page.getByLabel("Start date").fill("2026-03-01");
  await page.getByLabel("Expected end date", { exact: true }).fill("2026-08-30");
  await page.getByRole("button", { name: "Save internship" }).click();
  const thirdInternship = page.getByRole("article").filter({ hasText: "Design Intern" });
  await thirdInternship.getByRole("button", { name: "Start internship" }).click();
  const thirdStartConfirmation = page.getByRole("dialog", { name: "Start this internship?" });
  await expect(thirdStartConfirmation).toBeVisible();
  await thirdStartConfirmation.getByRole("button", { name: "Start internship" }).click();
  const thirdUnreadBell = page.getByRole("link", { name: /notifications, 1 unread/i });
  await expect(thirdUnreadBell).toBeVisible({ timeout: 15_000 });
  await thirdUnreadBell.click();
  const thirdStartedNotification = page.getByRole("article").filter({ hasText: "Third Studio" });
  await expect(thirdStartedNotification).toBeVisible();
  page.once("dialog", (dialog) => void dialog.accept());
  await thirdStartedNotification.getByRole("button", { name: /delete/i }).click();
  await expect(primaryNavigation.getByRole("link", { name: "Notifications", exact: true })).toBeVisible();
  await page.goto("/internships");
  await expect(page.getByRole("heading", { name: "My Internship", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Open profile menu" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("correct-horse-42");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/internships");
  await expect(page.getByRole("heading", { name: "My Internship", exact: true })).toBeVisible();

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
