import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  hasExactConfirmation,
  isRecentAuthentication,
  isValidDocumentId,
  resettableWorkspaceCollections
} from "./accountDataValidation.js";

describe("account data operation guards", () => {
  const now = Date.parse("2026-12-05T12:00:00.000Z");

  it("accepts only exact confirmation phrases", () => {
    assert.equal(hasExactConfirmation({ confirmation: "RESET DATA" }, "RESET DATA"), true);
    assert.equal(hasExactConfirmation({ confirmation: "reset data" }, "RESET DATA"), false);
    assert.equal(hasExactConfirmation(null, "RESET DATA"), false);
    assert.equal(hasExactConfirmation({ confirmation: "DELETE" }, "RESET DATA"), false);
  });

  it("allows only recent, non-future authentication timestamps", () => {
    assert.equal(isRecentAuthentication(now / 1000, now), true);
    assert.equal(isRecentAuthentication(now / 1000 - 300, now), true);
    assert.equal(isRecentAuthentication(now / 1000 - 301, now), false);
    assert.equal(isRecentAuthentication(now / 1000 + 1, now), false);
    assert.equal(isRecentAuthentication(undefined, now), false);
  });

  it("rejects malformed document IDs and keeps legal/profile data outside workspace reset", () => {
    assert.equal(isValidDocumentId("internship-id"), true);
    assert.equal(isValidDocumentId("bad/id"), false);
    assert.equal(isValidDocumentId(".."), false);
    assert.deepEqual(resettableWorkspaceCollections, [
      "internships",
      "notifications",
      "notificationPreferences"
    ]);
  });
});
