import { describe, expect, it } from "vitest";
import {
  defaultNotificationPreferences,
  validateNotificationPreferences
} from "./notificationService";

describe("notification preferences validation", () => {
  it("accepts the default preference set", () => {
    expect(() => validateNotificationPreferences(defaultNotificationPreferences)).not.toThrow();
  });

  it("rejects invalid local times", () => {
    const preferences = structuredClone(defaultNotificationPreferences);
    preferences.quietHours.start = "25:00";

    expect(() => validateNotificationPreferences(preferences)).toThrow("reminder times");
  });

  it("rejects duplicate workdays and unsupported advance intervals", () => {
    const duplicateDays = structuredClone(defaultNotificationPreferences);
    duplicateDays.workingDays = [1, 1];
    expect(() => validateNotificationPreferences(duplicateDays)).toThrow("reminder times");

    const unsupportedInterval = structuredClone(defaultNotificationPreferences);
    unsupportedInterval.advanceIntervalsMinutes = [42];
    expect(() => validateNotificationPreferences(unsupportedInterval)).toThrow("reminder times");
  });

  it("keeps security notices enabled, allows email preference, and rejects unconfigured push", () => {
    const disabledSecurity = structuredClone(defaultNotificationPreferences);
    disabledSecurity.categories.system = false;
    expect(() => validateNotificationPreferences(disabledSecurity)).toThrow("valid notification");

    const emailEnabled = structuredClone(defaultNotificationPreferences);
    emailEnabled.channels.email = true;
    expect(() => validateNotificationPreferences(emailEnabled)).not.toThrow();

    const pushEnabled = structuredClone(defaultNotificationPreferences);
    pushEnabled.channels.push = true;
    expect(() => validateNotificationPreferences(pushEnabled)).toThrow("Browser push");
  });
});
