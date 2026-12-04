import { describe, expect, it } from "vitest";
import { resolveAppCheckSiteKey } from "./client";

describe("resolveAppCheckSiteKey", () => {
  it("does not require App Check configuration outside production", () => {
    expect(resolveAppCheckSiteKey(false, undefined)).toBeNull();
  });

  it("requires a site key in production", () => {
    expect(() => resolveAppCheckSiteKey(true, undefined)).toThrow(
      "VITE_FIREBASE_APPCHECK_SITE_KEY"
    );
  });

  it("trims and returns the configured production site key", () => {
    expect(resolveAppCheckSiteKey(true, " site-key ")).toBe("site-key");
  });
});
