export const resettableWorkspaceCollections = [
  "internships",
  "notifications",
  "notificationPreferences"
] as const;

const recentAuthenticationWindowSeconds = 5 * 60;

export function isRecentAuthentication(value: unknown, now = Date.now()): boolean {
  if (typeof value !== "number" || !Number.isFinite(value)) return false;
  const ageInSeconds = now / 1000 - value;
  return ageInSeconds >= 0 && ageInSeconds <= recentAuthenticationWindowSeconds;
}

export function hasExactConfirmation(value: unknown, expected: string): boolean {
  return typeof value === "object"
    && value !== null
    && "confirmation" in value
    && value.confirmation === expected;
}

export function isValidDocumentId(value: unknown): value is string {
  return typeof value === "string"
    && value.length > 0
    && value.length <= 150
    && value !== "."
    && value !== ".."
    && !/[\/\u0000-\u001f]/.test(value);
}
