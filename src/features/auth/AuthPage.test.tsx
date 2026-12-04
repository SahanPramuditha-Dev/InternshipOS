import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthPage } from "./AuthPage";
import { assessPasswordStrength } from "./passwordStrength";
import { loginWithEmail, loginWithGoogle, registerWithEmail } from "./authActions";

const { getFirebaseClient } = vi.hoisted(() => ({
  getFirebaseClient: vi.fn().mockResolvedValue(null)
}));

vi.mock("../../lib/firebase/client", () => ({
  getFirebaseClient: (...args: unknown[]) => getFirebaseClient(...args)
}));

vi.mock("../../app/theme/ThemeControl", () => ({
  ThemeControl: () => null
}));

vi.mock("./AuthProvider", () => ({
  useAuth: () => ({
    status: "signedOut",
    user: null,
    error: null,
    refreshVerification: vi.fn(),
    signOut: vi.fn()
  })
}));

vi.mock("./authActions", () => ({
  loginWithEmail: vi.fn(),
  loginWithGoogle: vi.fn(),
  readableAuthError: (reason: unknown) => String(reason),
  registerWithEmail: vi.fn(),
  resendVerification: vi.fn(),
  sendPasswordReset: vi.fn()
}));

function renderAuthPage() {
  return render(<MemoryRouter><AuthPage /></MemoryRouter>);
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  getFirebaseClient.mockResolvedValue(null);
});

describe("authentication password controls", () => {
  it("uses session persistence by default and passes the remember choice to email and Google sign-in", async () => {
    getFirebaseClient.mockResolvedValue({ auth: {} });
    renderAuthPage();

    expect(screen.getByRole("checkbox", { name: "Remember me on this device" })).not.toBeChecked();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "avery@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "example1" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await vi.waitFor(() => expect(loginWithEmail).toHaveBeenCalledWith(
      { },
      "avery@example.com",
      "example1",
      false
    ));

    fireEvent.click(screen.getByRole("checkbox", { name: "Remember me on this device" }));
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));

    await vi.waitFor(() => expect(loginWithGoogle).toHaveBeenCalledWith({}, true));
  });

  it("allows revealing the sign-in password", () => {
    renderAuthPage();
    const password = screen.getByLabelText("Password");

    expect(password).toHaveAttribute("type", "password");
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(password).toHaveAttribute("type", "text");
    fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(password).toHaveAttribute("type", "password");
  });

  it("shows a confirmation field and strength meter only during account creation", () => {
    renderAuthPage();
    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));

    expect(screen.getByLabelText("Confirm password")).toBeInTheDocument();
    expect(screen.getByRole("meter", { name: "Password strength" })).toHaveAttribute("aria-valuetext", "Not entered");

    fireEvent.click(screen.getByRole("button", { name: "Back to sign in" }));
    expect(screen.queryByLabelText("Confirm password")).not.toBeInTheDocument();
    expect(screen.queryByRole("meter", { name: "Password strength" })).not.toBeInTheDocument();
  });

  it("requires Terms and Privacy acknowledgement before email registration", async () => {
    const firestore = {};
    const auth = {};
    const getFirestore = vi.fn().mockResolvedValue(firestore);
    getFirebaseClient.mockResolvedValue({ auth, getFirestore });
    renderAuthPage();
    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));

    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Avery" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "avery@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "example1" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "example1" } });
    fireEvent.submit(screen.getByRole("button", { name: "Create account" }).closest("form")!);

    expect(screen.getByRole("alert")).toHaveTextContent("Accept the Terms of Service");
    expect(getFirebaseClient).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("checkbox", { name: /agree to the Terms of Service/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /acknowledge the Privacy Policy/ }));
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    await vi.waitFor(() => expect(registerWithEmail).toHaveBeenCalledWith(
      auth,
      firestore,
      "Avery",
      "avery@example.com",
      "example1"
    ));
  });

  it("requires legal acknowledgement before Google registration", () => {
    renderAuthPage();
    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));

    expect(screen.getByRole("alert")).toHaveTextContent("before continuing with Google");
    expect(getFirebaseClient).not.toHaveBeenCalled();
  });

  it("rejects a whitespace-only name during registration", () => {
    renderAuthPage();
    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "   " } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "avery@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "example1" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "example1" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /agree to the Terms of Service/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /acknowledge the Privacy Policy/ }));
    fireEvent.submit(screen.getByRole("button", { name: "Create account" }).closest("form")!);

    expect(screen.getByRole("alert")).toHaveTextContent("Enter your name.");
    expect(getFirebaseClient).not.toHaveBeenCalled();
  });

  it("prevents account creation when password confirmation does not match", () => {
    renderAuthPage();
    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Avery" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "avery@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "example1" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "example2" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /agree to the Terms of Service/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /acknowledge the Privacy Policy/ }));
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Passwords do not match.");
    expect(getFirebaseClient).not.toHaveBeenCalled();
  });
});

describe("password strength guidance", () => {
  it("distinguishes the minimum length from longer, varied passwords", () => {
    expect(assessPasswordStrength("short").label).toBe("Too short");
    expect(assessPasswordStrength("abcdef").label).toBe("Weak");
    expect(assessPasswordStrength("LongerPass9!").label).toBe("Strong");
  });
});
