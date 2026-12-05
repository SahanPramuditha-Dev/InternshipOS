import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { getFirebaseClient } from "./lib/firebase/client";

vi.mock("./lib/firebase/client", () => ({
  isFirebaseConfigured: false,
  getFirebaseClient: vi.fn().mockResolvedValue(null)
}));

describe("authentication entry point", () => {
  beforeEach(() => {
    cleanup();
    window.history.replaceState({}, "", "/");
    window.localStorage.clear();
    vi.mocked(getFirebaseClient).mockResolvedValue(null);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("shows only session loading while Firebase restores the saved session", () => {
    render(<App />);

    expect(screen.getByRole("status")).toHaveTextContent("Checking your saved session");
    expect(screen.queryByRole("heading", { name: /your work matters/i })).not.toBeInTheDocument();
  });

  it("reveals branded loading UI after a short delay and updates its message if delayed", () => {
    vi.mocked(getFirebaseClient).mockReturnValue(new Promise<null>(() => {}));
    vi.useFakeTimers();
    render(<App />);

    expect(screen.queryByRole("heading", { name: /getting your workspace ready/i })).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(screen.getByRole("heading", { name: /getting your workspace ready/i })).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2350);
    });
    expect(screen.getByRole("status")).toHaveTextContent("Still connecting securely");
  });

  it("explains Firebase setup before presenting sign-in controls", async () => {
    render(<App />);

    expect(await screen.findByRole("heading", { name: /connect firebase to continue/i })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("SETUP REQUIRED");
    expect(screen.getByRole("img", { name: /internship journey/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /sign in/i })).not.toBeInTheDocument();
  });

  it("persists a selected theme and applies it immediately", async () => {
    render(<App />);

    const appearance = await screen.findByRole("button", { name: "Appearance: Light" });
    fireEvent.click(appearance);
    const darkTheme = screen.getByRole("button", { name: "Dark" });
    fireEvent.click(darkTheme);

    expect(appearance).toHaveAttribute("aria-expanded", "false");
    expect(darkTheme).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem("internshipos.theme")).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.querySelector(".theme-reveal-overlay")).toBeNull();
  });

  it("keeps core-screen sample records clearly isolated in the design preview", async () => {
    window.history.replaceState({}, "", "/design-review");
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Good morning, Alex" }, { timeout: 10_000 })).toBeInTheDocument();
    expect(screen.getByText(/illustrative records for layout review only/i)).toBeInTheDocument();

    fireEvent.click(within(screen.getByRole("navigation", { name: "Design preview screens" })).getByRole("button", { name: "Daily Journal" }));
    fireEvent.click(screen.getByRole("button", { name: "Add activity" }));
    fireEvent.change(screen.getByLabelText("Activity title"), { target: { value: "Review component states" } });
    fireEvent.click(screen.getByRole("button", { name: "Add to preview" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Preview activity added. It has not been saved.");
    expect(screen.getByRole("heading", { name: "Review component states" })).toBeInTheDocument();
    expect(screen.getByText("Preview-only data")).toBeInTheDocument();

    fireEvent.click(within(screen.getByRole("navigation", { name: "Design preview screens" })).getByRole("button", { name: "Tasks" }));
    fireEvent.click(within(screen.getByRole("group", { name: "Task view" })).getByRole("button", { name: "Board" }));
    expect(screen.getByRole("region", { name: "In progress tasks" })).toBeInTheDocument();

    fireEvent.click(within(screen.getByRole("navigation", { name: "Design preview screens" })).getByRole("button", { name: "Attendance" }));
    fireEvent.click(screen.getByRole("button", { name: "Check in" }));
    expect(screen.getByRole("status")).toHaveTextContent("No attendance record was saved");
    fireEvent.click(within(screen.getByRole("navigation", { name: "Design preview screens" })).getByRole("button", { name: "Dashboard" }));
    expect(screen.getByText("Checked in · preview")).toBeInTheDocument();
  }, 15_000);
});
