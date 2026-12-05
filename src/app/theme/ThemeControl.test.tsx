import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeControl } from "./ThemeControl";

const mocks = vi.hoisted(() => ({ setPreference: vi.fn() }));
let preference: "light" | "dark" | "system" = "light";

vi.mock("./ThemeProvider", () => ({
  useTheme: () => ({ preference, setPreference: mocks.setPreference, syncError: null })
}));

describe("ThemeControl", () => {
  beforeEach(() => {
    preference = "light";
    mocks.setPreference.mockClear();
  });
  afterEach(cleanup);

  it("shows the active theme in a single sun and moon switch", () => {
    render(<ThemeControl />);

    expect(screen.getByRole("switch", { name: "Dark mode" })).toHaveAttribute("aria-checked", "false");
    expect(screen.queryByRole("group", { name: "Color theme" })).not.toBeInTheDocument();
  });

  it("toggles directly to dark mode", () => {
    render(<ThemeControl />);

    fireEvent.click(screen.getByRole("switch", { name: "Dark mode" }));

    expect(mocks.setPreference).toHaveBeenCalledWith("dark");
  });

  it("toggles directly to light mode when dark mode is active", () => {
    preference = "dark";
    render(<ThemeControl />);

    expect(screen.getByRole("switch", { name: "Dark mode" })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("switch", { name: "Dark mode" }));

    expect(mocks.setPreference).toHaveBeenCalledWith("light");
  });
});
