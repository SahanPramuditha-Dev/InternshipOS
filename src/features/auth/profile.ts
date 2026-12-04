import type { Firestore } from "firebase/firestore";
import type { User } from "firebase/auth";
import type { ThemePreference } from "../../app/theme/appearance";

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  activeInternshipId: string | null;
  timezone: string;
  onboardingStatus: "pending" | "complete" | null;
  preferences: {
    theme: ThemePreference;
    trustedDeviceCache: boolean;
  };
}

export async function ensureUserProfile(firestore: Firestore, user: User): Promise<void> {
  const email = user.email;
  if (!email || !user.emailVerified) {
    throw new Error("A verified email is required to create your private profile.");
  }

  const firestoreSdk = await import("firebase/firestore");
  const profileRef = firestoreSdk.doc(firestore, "users", user.uid);
  await firestoreSdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(profileRef);
    if (!snapshot.exists()) {
      transaction.set(profileRef, {
        uid: user.uid,
        displayName: user.displayName?.trim() || email.split("@")[0],
        email,
        activeInternshipId: null,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
        onboardingStatus: "pending",
        preferences: {
          theme: "light",
          trustedDeviceCache: false
        },
        schemaVersion: 1,
        createdAt: firestoreSdk.serverTimestamp(),
        updatedAt: firestoreSdk.serverTimestamp()
      });
    }
  });
}

export async function getUserProfile(firestore: Firestore, uid: string): Promise<UserProfile> {
  const firestoreSdk = await import("firebase/firestore");
  const snapshot = await firestoreSdk.getDoc(firestoreSdk.doc(firestore, "users", uid));
  if (!snapshot.exists()) {
    throw new Error("Your profile could not be found. Sign out and sign in again to retry setup.");
  }

  const data = snapshot.data();
  if (
    typeof data.displayName !== "string"
    || typeof data.email !== "string"
    || typeof data.timezone !== "string"
    || (data.activeInternshipId !== null && typeof data.activeInternshipId !== "string")
  ) {
    throw new Error("Your profile has invalid data and could not be loaded.");
  }
  const savedTheme = data.preferences?.theme;
  const onboardingStatus = data.onboardingStatus;
  if (savedTheme !== undefined && savedTheme !== "light" && savedTheme !== "dark" && savedTheme !== "system") {
    throw new Error("Your saved theme preference is invalid. Update it in appearance settings.");
  }
  if (
    onboardingStatus !== undefined
    && onboardingStatus !== "pending"
    && onboardingStatus !== "complete"
  ) {
    throw new Error("Your onboarding status is invalid. Contact support to continue.");
  }
  if (
    data.preferences !== undefined
    && (typeof data.preferences !== "object"
      || data.preferences === null
      || typeof data.preferences.trustedDeviceCache !== "boolean")
  ) {
    throw new Error("Your profile preferences are invalid and could not be loaded.");
  }
  try {
    new Intl.DateTimeFormat("en", { timeZone: data.timezone });
  } catch {
    throw new Error("Your profile has an invalid timezone. Update it in profile settings.");
  }

  return {
    uid,
    displayName: data.displayName,
    email: data.email,
    activeInternshipId: data.activeInternshipId,
    timezone: data.timezone,
    onboardingStatus: onboardingStatus ?? null,
    preferences: {
      theme: savedTheme ?? "light",
      trustedDeviceCache: data.preferences?.trustedDeviceCache ?? false
    }
  };
}

export async function updateUserProfile(
  firestore: Firestore,
  uid: string,
  changes: Pick<UserProfile, "displayName" | "timezone">
): Promise<void> {
  const displayName = changes.displayName.trim();
  const timezone = changes.timezone.trim();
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

  const firestoreSdk = await import("firebase/firestore");
  await firestoreSdk.updateDoc(firestoreSdk.doc(firestore, "users", uid), {
    displayName,
    timezone,
    updatedAt: firestoreSdk.serverTimestamp()
  });
}

export async function updateUserTheme(
  firestore: Firestore,
  uid: string,
  theme: ThemePreference
): Promise<void> {
  const firestoreSdk = await import("firebase/firestore");
  await firestoreSdk.updateDoc(firestoreSdk.doc(firestore, "users", uid), {
    "preferences.theme": theme,
    updatedAt: firestoreSdk.serverTimestamp()
  });
}
