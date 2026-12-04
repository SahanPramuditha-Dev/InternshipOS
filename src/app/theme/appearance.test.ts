import { describe, expect, it } from "vitest";
import { parseThemePreference, resolveTheme } from "./appearance";

describe("theme preference", () => {
  it("uses light for absent or invalid stored preferences", () => {
    expect(parseThemePreference(null)).toBe("light");
    expect(parseThemePreference("sepia")).toBe("light");
  });

  it("resolves system preference without changing explicit choices", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
});
