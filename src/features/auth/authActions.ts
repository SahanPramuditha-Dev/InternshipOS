import type { Auth, UserCredential } from "firebase/auth";
import type { Firestore } from "firebase/firestore";
import { recordRequiredLegalAcceptance } from "../legal/legalConsent";

export async function registerWithEmail(
  auth: Auth,
  firestore: Firestore,
  name: string,
  email: string,
  password: string
): Promise<void> {
  const authSdk = await import("firebase/auth");
  await authSdk.setPersistence(auth, authSdk.browserSessionPersistence);
  const credential = await authSdk.createUserWithEmailAndPassword(auth, email.trim(), password);
  if (name.trim()) await authSdk.updateProfile(credential.user, { displayName: name.trim() });
  let acceptanceFailed = false;
  let acceptanceError: unknown;
  try {
    await recordRequiredLegalAcceptance(firestore, credential.user.uid);
  } catch (reason) {
    acceptanceFailed = true;
    acceptanceError = reason;
  }
  await authSdk.sendEmailVerification(credential.user);
  if (acceptanceFailed) throw acceptanceError;
}

export async function loginWithEmail(auth: Auth, email: string, password: string, rememberSession = false): Promise<void> {
  const authSdk = await import("firebase/auth");
  await authSdk.setPersistence(auth, rememberSession ? authSdk.browserLocalPersistence : authSdk.browserSessionPersistence);
  await authSdk.signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function loginWithGoogle(auth: Auth, rememberSession = false): Promise<UserCredential> {
  const authSdk = await import("firebase/auth");
  await authSdk.setPersistence(auth, rememberSession ? authSdk.browserLocalPersistence : authSdk.browserSessionPersistence);
  return authSdk.signInWithPopup(auth, new authSdk.GoogleAuthProvider());
}

export async function sendPasswordReset(auth: Auth, email: string): Promise<void> {
  const authSdk = await import("firebase/auth");
  await authSdk.sendPasswordResetEmail(auth, email.trim());
}

export async function resendVerification(auth: Auth): Promise<void> {
  if (!auth.currentUser) throw new Error("Sign in again before requesting a verification email.");
  const authSdk = await import("firebase/auth");
  await authSdk.sendEmailVerification(auth.currentUser);
}

export async function reauthenticateForAccountDeletion(auth: Auth, password: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in again before deleting your account.");

  const authSdk = await import("firebase/auth");
  if (user.providerData.some((provider) => provider.providerId === "password")) {
    if (!user.email || !password) throw new Error("Enter your current password to continue.");
    const credential = authSdk.EmailAuthProvider.credential(user.email, password);
    await authSdk.reauthenticateWithCredential(user, credential);
    return;
  }

  if (user.providerData.some((provider) => provider.providerId === "google.com")) {
    await authSdk.reauthenticateWithPopup(user, new authSdk.GoogleAuthProvider());
    return;
  }

  throw new Error("Reauthentication is not available for this sign-in method. Contact support before deleting your account.");
}

export function readableAuthError(error: unknown): string {
  const code = typeof error === "object" && error !== null && "code" in error
    ? String(error.code)
    : "";
  const messages: Record<string, string> = {
    "auth/email-already-in-use": "An account already uses this email. Try signing in instead.",
    "auth/account-exists-with-different-credential": "An account already uses this email. Sign in using your existing method.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/invalid-credential": "The email or password is incorrect.",
    "auth/user-not-found": "The email or password is incorrect.",
    "auth/user-disabled": "This account is disabled. Contact support.",
    "auth/weak-password": "Choose a stronger password with at least 6 characters.",
    "auth/popup-closed-by-user": "The Google sign-in window was closed before completion.",
    "auth/popup-blocked": "Your browser blocked the Google sign-in window. Allow pop-ups and try again.",
    "auth/operation-not-allowed": "This sign-in method is not enabled for the Firebase project.",
    "auth/too-many-requests": "Too many attempts. Wait a little while and try again.",
    "auth/requires-recent-login": "Reauthenticate before continuing with this sensitive action.",
    "auth/wrong-password": "The password is incorrect."
  };
  if (messages[code]) return messages[code];
  if (error instanceof Error && error.message) return error.message;
  return "The sign-in request could not be completed. Please try again.";
}
