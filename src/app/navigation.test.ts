import { describe, expect, it } from "vitest";
import { isAppNavigationActive } from "./navigation";

describe("app navigation active state", () => {
  it("keeps the internship section active on its history route", () => {
    expect(isAppNavigationActive("/internships/history", "/internships")).toBe(true);
  });

  it("keeps notification settings grouped under Notifications", () => {
    expect(isAppNavigationActive("/settings/notifications", "/notifications")).toBe(true);
  });

  it("does not mark unrelated routes active", () => {
    expect(isAppNavigationActive("/reports", "/tasks")).toBe(false);
  });
});
