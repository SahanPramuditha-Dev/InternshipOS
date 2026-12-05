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
  it("gives account creation and sign-in distinct welcome messaging", () => {
    renderAuthPage();
    expect(screen.getByRole("heading", { name: /Your work matters/ })).toBeInTheDocument();
    expect(screen.getByRole("figure", { name: "Your week, taking shape." })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));

    expect(screen.getByRole("heading", { name: /Start your next chapter with confidence/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Create your private workspace/ })).toHaveFocus();
    expect(screen.getByText(/Build a personal record of what you do/)).toBeInTheDocument();
    expect(screen.getByRole("figure", { name: "Your week, taking shape." })).toBeInTheDocument();
  });

  it("aligns the auth card when changing modes on mobile", async () => {
    const matchMediaDescriptor = Object.getOwnPropertyDescriptor(window, "matchMedia");
    const scrollDescriptor = Object.getOwnPropertyDescriptor(window, "scrollTo");
    const scrollTo = vi.fn();
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn((query: string) => ({
        matches: query === "(max-width: 1023px)",
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn().mockReturnValue(true)
      }))
    });
    Object.defineProperty(window, "scrollTo", {
      configurable: true,
      value: scrollTo
    });

    try {
      renderAuthPage();
      fireEvent.click(screen.getByRole("button", { name: "Create an account" }));

      await vi.waitFor(() => expect(scrollTo).toHaveBeenCalledWith({ behavior: "smooth", top: 0 }));
    } finally {
      cleanup();
      if (matchMediaDescriptor) {
        Object.defineProperty(window, "matchMedia", matchMediaDescriptor);
      } else {
        Reflect.deleteProperty(window, "matchMedia");
      }
      if (scrollDescriptor) {
        Object.defineProperty(window, "scrollTo", scrollDescriptor);
      } else {
        Reflect.deleteProperty(window, "scrollTo");
      }
    }
  });

  it("resets the page scroll when changing modes on desktop", async () => {
    const matchMediaDescriptor = Object.getOwnPropertyDescriptor(window, "matchMedia");
    const scrollDescriptor = Object.getOwnPropertyDescriptor(window, "scrollTo");
    const scrollTo = vi.fn();
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn().mockReturnValue(true)
      }))
    });
    Object.defineProperty(window, "scrollTo", {
      configurable: true,
      value: scrollTo
    });

    try {
      renderAuthPage();
      fireEvent.click(screen.getByRole("button", { name: "Create an account" }));

      await vi.waitFor(() => expect(scrollTo).toHaveBeenCalledWith({ behavior: "smooth", top: 0 }));
    } finally {
      cleanup();
      if (matchMediaDescriptor) {
        Object.defineProperty(window, "matchMedia", matchMediaDescriptor);
      } else {
        Reflect.deleteProperty(window, "matchMedia");
      }
      if (scrollDescriptor) {
        Object.defineProperty(window, "scrollTo", scrollDescriptor);
      } else {
        Reflect.deleteProperty(window, "scrollTo");
      }
    }
  });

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
    expect(screen.getByLabelText("Email")).toHaveAttribute("autoComplete", "off");
    expect(screen.getByLabelText("Email")).toHaveValue("");
    expect(screen.getByLabelText("Password")).toHaveAttribute("autoComplete", "new-password");
    expect(screen.getByLabelText("Password")).toHaveValue("");

    fireEvent.click(screen.getByRole("button", { name: "Back to sign in" }));
    expect(screen.queryByLabelText("Confirm password")).not.toBeInTheDocument();
    expect(screen.queryByRole("meter", { name: "Password strength" })).not.toBeInTheDocument();
  });

  it("opens legal documents in a modal without clearing signup fields", () => {
    renderAuthPage();
    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Avery" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "avery@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "example1" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "example1" } });

    const readTermsButton = screen.getByRole("button", { name: "Read Terms of Service" });
    readTermsButton.focus();
    fireEvent.click(readTermsButton);

    expect(screen.getByRole("dialog", { name: "Terms of Service" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Acceptance of terms" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Full name")).toHaveValue("Avery");
    expect(screen.getByLabelText("Email")).toHaveValue("avery@example.com");
    expect(screen.getByLabelText("Password")).toHaveValue("example1");
    expect(screen.getByLabelText("Confirm password")).toHaveValue("example1");
    expect(readTermsButton).toHaveFocus();
  });

  it("shows inline registration validation after a field has been visited", () => {
    renderAuthPage();
    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    const name = screen.getByLabelText("Full name");
    const email = screen.getByLabelText("Email");

    fireEvent.focus(name);
    fireEvent.blur(name);
    expect(screen.getByText("Enter your name.")).toBeInTheDocument();
    fireEvent.change(name, { target: { value: "Avery" } });
    fireEvent.change(email, { target: { value: "not-an-email" } });
    fireEvent.blur(email);
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    fireEvent.change(email, { target: { value: "avery@example.com" } });
    expect(screen.queryByText("Enter a valid email address.")).not.toBeInTheDocument();
  });

  it("requires Terms and Privacy acknowledgement before email registration", async () => {
    const firestore = {};
    const auth = {};
    const getFirestore = vi.fn().mockResolvedValue(firestore);
    getFirebaseClient.mockResolvedValue({ auth, getFirestore });
    renderAuthPage();
    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    const legalGroup = screen.getByRole("group", { name: "Required legal acknowledgements" });
    expect(legalGroup).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /agree to the Terms of Service/ })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: /acknowledge the Privacy Policy/ })).not.toBeChecked();
    expect(screen.getAllByText("Version 0.1.0 · Updated 2026-12-05")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Read Terms of Service" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Read Privacy Policy" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create account" })).toBeDisabled();
    expect(screen.getByText("Agree to both documents to continue.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Avery" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "avery@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "example1" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "example1" } });
    fireEvent.submit(screen.getByRole("button", { name: "Create account" }).closest("form")!);

    expect(screen.getByRole("alert")).toHaveTextContent("Accept the Terms of Service and acknowledge the Privacy Policy");
    expect(legalGroup).toHaveAttribute("aria-describedby", "auth-legal-error");
    expect(screen.getByRole("checkbox", { name: /agree to the Terms of Service/ }))
      .toHaveAttribute("aria-describedby", "auth-legal-error");
    expect(screen.getByRole("checkbox", { name: /agree to the Terms of Service/ })).toHaveFocus();
    expect(getFirebaseClient).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("checkbox", { name: /agree to the Terms of Service/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /acknowledge the Privacy Policy/ }));
    expect(screen.getByRole("button", { name: "Create account" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    await vi.waitFor(() => expect(registerWithEmail).toHaveBeenCalledWith(
      auth,
      firestore,
      "Avery",
      "avery@example.com",
      "example1"
    ));
  });

  it("keeps Google registration disabled until both legal documents are acknowledged", () => {
    renderAuthPage();
    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    const googleButton = screen.getByRole("button", { name: "Continue with Google" });

    expect(googleButton).toBeDisabled();
    expect(getFirebaseClient).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("checkbox", { name: /agree to the Terms of Service/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /acknowledge the Privacy Policy/ }));
    expect(googleButton).toBeEnabled();
  });

  it("announces Google sign-in loading and authentication errors", async () => {
    let failGoogleSignIn = () => {};
    vi.mocked(loginWithGoogle).mockReturnValue(new Promise((_, reject) => {
      failGoogleSignIn = () => reject(new Error("Google sign-in failed."));
    }));
    getFirebaseClient.mockResolvedValue({ auth: {} });
    renderAuthPage();
    const googleButton = screen.getByRole("button", { name: "Continue with Google" });

    fireEvent.click(googleButton);
    expect(await screen.findByRole("button", { name: "Connecting to Google…" })).toBeDisabled();
    failGoogleSignIn();

    expect(await screen.findByRole("alert")).toHaveTextContent("Error: Google sign-in failed.");
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeEnabled();
  });

  it("rejects a whitespace-only name during registration", () => {
    renderAuthPage();
    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "   " } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "avery@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "example1" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "example1" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /agree to the Terms of Service/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /acknowledge the Privacy Policy/ }));
    fireEvent.submit(screen.getByRole("button", { name: "Create account" }).closest("form")!);

    expect(screen.getByRole("alert")).toHaveTextContent("Enter your name.");
    expect(screen.getByLabelText("Full name")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Full name")).toHaveAttribute("aria-describedby", "auth-name-error");
    expect(screen.getByLabelText("Full name")).toHaveFocus();
    expect(getFirebaseClient).not.toHaveBeenCalled();
  });

  it("prevents account creation when password confirmation does not match", () => {
    renderAuthPage();
    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Avery" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "avery@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "example1" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "example2" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /agree to the Terms of Service/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /acknowledge the Privacy Policy/ }));
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Passwords do not match.");
    expect(screen.getByLabelText("Confirm password")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Confirm password")).toHaveAttribute("aria-describedby", "auth-confirm-password-error");
    expect(screen.getByLabelText("Confirm password")).toHaveFocus();
    expect(getFirebaseClient).not.toHaveBeenCalled();
  });

  it("does not submit account creation twice while the first request is pending", async () => {
    let finishRegistration = () => {};
    vi.mocked(registerWithEmail).mockImplementation(() => new Promise<void>((resolve) => {
      finishRegistration = resolve;
    }));
    getFirebaseClient.mockResolvedValue({
      auth: {},
      getFirestore: vi.fn().mockResolvedValue({})
    });

    renderAuthPage();
    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Avery" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "avery@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "example1" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "example1" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /agree to the Terms of Service/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /acknowledge the Privacy Policy/ }));
    const form = screen.getByRole("button", { name: "Create account" }).closest("form")!;

    try {
      fireEvent.submit(form);
      await vi.waitFor(() => expect(registerWithEmail).toHaveBeenCalledTimes(1));
      expect(await screen.findByRole("button", { name: "Creating account…" })).toBeDisabled();
      fireEvent.submit(form);
      expect(registerWithEmail).toHaveBeenCalledTimes(1);
    } finally {
      finishRegistration();
      await vi.waitFor(() => expect(screen.getByRole("button", { name: "Create account" })).toBeEnabled());
      vi.mocked(registerWithEmail).mockReset();
    }
  });

  it("disables mode switching while an authentication request is running", async () => {
    let finishLogin = () => {};
    vi.mocked(loginWithEmail).mockReturnValue(new Promise<void>((resolve) => {
      finishLogin = resolve;
    }));
    getFirebaseClient.mockResolvedValue({ auth: {} });

    renderAuthPage();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "avery@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "example1" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    try {
      expect(await screen.findByRole("button", { name: /Please wait/ })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Create an account" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Forgot password?" })).toBeDisabled();
    } finally {
      finishLogin();
      await vi.waitFor(() => expect(screen.getByRole("button", { name: "Create an account" })).toBeEnabled());
      vi.mocked(loginWithEmail).mockReset();
    }
  });
});

describe("password strength guidance", () => {
  it("reports all four strength levels and marks short passwords weak", () => {
    expect(assessPasswordStrength("short").label).toBe("Weak");
    expect(assessPasswordStrength("abcdef").label).toBe("Weak");
    expect(assessPasswordStrength("Abcdef").label).toBe("Fair");
    expect(assessPasswordStrength("LongerPass").label).toBe("Good");
    expect(assessPasswordStrength("LongerPass9!").label).toBe("Strong");
  });
});
