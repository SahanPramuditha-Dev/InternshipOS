import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeControl } from "./ThemeControl";

const mocks = vi.hoisted(() => ({ setPreference: vi.fn() }));

vi.mock("./ThemeProvider", () => ({
  useTheme: () => ({ preference: "light", setPreference: mocks.setPreference, syncError: null })
}));

describe("ThemeControl", () => {
  beforeEach(() => mocks.setPreference.mockClear());
  afterEach(cleanup);

  it("shows one appearance trigger with all theme preferences", () => {
    render(<ThemeControl />);

    const trigger = screen.getByRole("button", { name: "Appearance: Light" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(trigger);

    const options = screen.getByRole("group", { name: "Choose appearance" });
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(within(options).getByRole("button", { name: "Light" })).toHaveAttribute("aria-pressed", "true");
    expect(within(options).getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "false");
    expect(within(options).getByRole("button", { name: "System" })).toHaveAttribute("aria-pressed", "false");
  });

  it("applies the selected preference and closes the options", () => {
    render(<ThemeControl />);

    const trigger = screen.getByRole("button", { name: "Appearance: Light" });
    fireEvent.click(trigger);
    fireEvent.click(within(screen.getByRole("group", { name: "Choose appearance" })).getByRole("button", { name: "Dark" }));

    expect(mocks.setPreference).toHaveBeenCalledWith("dark");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveFocus();
    expect(document.getElementById(trigger.getAttribute("aria-controls")!)).toHaveAttribute("hidden");
  });

  it("closes on Escape and returns focus to the trigger", () => {
    render(<ThemeControl />);
    const trigger = screen.getByRole("button", { name: "Appearance: Light" });
    fireEvent.click(trigger);

    fireEvent.keyDown(document, { key: "Escape" });

    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveFocus();
  });

  it("closes when clicking outside the appearance menu", () => {
    render(
      <>
        <ThemeControl />
        <button type="button">Outside</button>
      </>
    );
    const trigger = screen.getByRole("button", { name: "Appearance: Light" });
    fireEvent.click(trigger);

    fireEvent.pointerDown(screen.getByRole("button", { name: "Outside" }));

    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });
});
