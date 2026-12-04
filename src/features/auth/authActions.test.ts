import type { Auth } from "firebase/auth";
import { afterEach, describe, expect, it, vi } from "vitest";
import { browserLocalPersistence, browserSessionPersistence } from "firebase/auth";
import { loginWithEmail, loginWithGoogle, readableAuthError } from "./authActions";

const {
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup
} = vi.hoisted(() => ({
  setPersistence: vi.fn().mockResolvedValue(undefined),
  signInWithEmailAndPassword: vi.fn().mockResolvedValue(undefined),
  signInWithPopup: vi.fn().mockResolvedValue(undefined)
}));

vi.mock("firebase/auth", () => ({
  browserLocalPersistence: { type: "local" },
  browserSessionPersistence: { type: "session" },
  GoogleAuthProvider: class GoogleAuthProvider {},
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup
}));

afterEach(() => {
  vi.clearAllMocks();
});

describe("sign-in persistence", () => {
  it("uses session persistence unless the user chooses to be remembered", async () => {
    const auth = {} as Auth;

    await loginWithEmail(auth, " person@example.com ", "password");
    expect(setPersistence).toHaveBeenLastCalledWith(auth, browserSessionPersistence);
    expect(signInWithEmailAndPassword).toHaveBeenCalledWith(auth, "person@example.com", "password");

    await loginWithEmail(auth, "person@example.com", "password", true);
    expect(setPersistence).toHaveBeenLastCalledWith(auth, browserLocalPersistence);
  });

  describe("registration errors", () => {
    it("explains duplicate accounts and invalid email input", () => {
      expect(readableAuthError({ code: "auth/email-already-in-use" })).toContain("Try signing in instead");
      expect(readableAuthError({ code: "auth/account-exists-with-different-credential" })).toContain("existing method");
      expect(readableAuthError({ code: "auth/invalid-email" })).toBe("Enter a valid email address.");
    });
  });

  it("applies the same persistence choice to Google sign-in", async () => {
    const auth = {} as Auth;

    await loginWithGoogle(auth);
    expect(setPersistence).toHaveBeenLastCalledWith(auth, browserSessionPersistence);

    await loginWithGoogle(auth, true);
    expect(setPersistence).toHaveBeenLastCalledWith(auth, browserLocalPersistence);
    expect(signInWithPopup).toHaveBeenCalledTimes(2);
  });
});
