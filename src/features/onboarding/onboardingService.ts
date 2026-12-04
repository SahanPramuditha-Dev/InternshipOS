import type { Firestore } from "firebase/firestore";
import type { InternshipInput } from "../internship/internshipService";
import { prepareInternshipInput } from "../internship/internshipService";
import {
  validateNotificationPreferences,
  type NotificationPreferences
} from "../notifications/notificationService";

export interface OnboardingInput {
  displayName: string;
  timezone: string;
  notificationPreferences: NotificationPreferences;
  initialInternship?: InternshipInput;
}

const initialInternshipId = "onboarding-first";

export async function completeOnboarding(
  firestore: Firestore,
  uid: string,
  input: OnboardingInput
): Promise<void> {
  const displayName = input.displayName.trim();
  const timezone = input.timezone.trim();
  if (!displayName || displayName.length > 80) {
    throw new Error("Name must be between 1 and 80 characters.");
  }
  if (!timezone || timezone.length > 100) {
    throw new Error("Enter a valid timezone.");
  }
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone });
  } catch {
    throw new Error("Enter a valid IANA timezone, such as America/New_York.");
  }
  validateNotificationPreferences(input.notificationPreferences);

  const initialInternship = input.initialInternship
    ? prepareInternshipInput(input.initialInternship)
    : null;
  if (initialInternship && !initialInternship.objectives) {
    throw new Error("Add at least one initial internship objective, or choose to skip the internship for now.");
  }

  const sdk = await import("firebase/firestore");
  const profileRef = sdk.doc(firestore, "users", uid);
  const preferencesRef = sdk.doc(firestore, "users", uid, "notificationPreferences", "current");
  const internshipRef = initialInternship
    ? sdk.doc(firestore, "users", uid, "internships", initialInternshipId)
    : null;

  await sdk.runTransaction(firestore, async (transaction) => {
    const profileSnapshot = await transaction.get(profileRef);
    if (!profileSnapshot.exists()) {
      throw new Error("Your profile could not be found. Sign out and sign in again to retry setup.");
    }
    if (profileSnapshot.get("onboardingStatus") === "complete") return;
    if (profileSnapshot.get("onboardingStatus") !== "pending") {
      throw new Error("Your account is not eligible for first-time setup. Refresh and try again.");
    }

    if (internshipRef) {
      const internshipSnapshot = await transaction.get(internshipRef);
      if (internshipSnapshot.exists()) {
        throw new Error("Your first internship setup already exists. Refresh and try again.");
      }
    }

    const now = sdk.serverTimestamp();
    transaction.update(profileRef, {
      displayName,
      timezone,
      onboardingStatus: "complete",
      updatedAt: now
    });
    transaction.set(preferencesRef, {
      ...input.notificationPreferences,
      updatedAt: now
    });
    if (initialInternship && internshipRef) {
      transaction.set(internshipRef, {
        ...initialInternship,
        status: "notStarted",
        revision: 1,
        completedAt: null,
        createdAt: now,
        updatedAt: now
      });
    }
  });
}
