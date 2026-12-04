import type { Firestore } from "firebase/firestore";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hasCurrentLegalAcceptance, recordRequiredLegalAcceptance } from "./legalConsent";

const {
  documentReference,
  runTransaction,
  serverTimestamp,
  transactionGet,
  transactionSet
} = vi.hoisted(() => ({
  documentReference: vi.fn((...segments: unknown[]) => segments.slice(1).join("/")),
  runTransaction: vi.fn(),
  serverTimestamp: vi.fn(() => "server-timestamp"),
  transactionGet: vi.fn(),
  transactionSet: vi.fn()
}));

vi.mock("firebase/firestore", () => ({
  doc: documentReference,
  runTransaction,
  serverTimestamp
}));

afterEach(() => {
  vi.clearAllMocks();
});

describe("legal acceptance records", () => {
  it("does not gate existing users on drafts that are not effective", async () => {
    expect(await hasCurrentLegalAcceptance({} as Firestore, "user-1")).toBe(true);
  });

  it("writes separate, versioned and timestamped required acknowledgements", async () => {
    transactionGet.mockResolvedValue({ exists: () => false });
    runTransaction.mockImplementation(async (_firestore, callback) => callback({
      get: transactionGet,
      set: transactionSet
    }));

    await recordRequiredLegalAcceptance({} as Firestore, "user-1");

    expect(transactionSet).toHaveBeenCalledTimes(2);
    expect(transactionSet).toHaveBeenCalledWith(
      "users/user-1/legalAcceptances/terms-0.1.0",
      {
        userId: "user-1",
        documentId: "terms",
        documentVersion: "0.1.0",
        consentType: "terms_acceptance",
        acceptedAt: "server-timestamp"
      }
    );
    expect(transactionSet).toHaveBeenCalledWith(
      "users/user-1/legalAcceptances/privacy-0.1.0",
      {
        userId: "user-1",
        documentId: "privacy",
        documentVersion: "0.1.0",
        consentType: "privacy_acknowledgement",
        acceptedAt: "server-timestamp"
      }
    );
  });

  it("does not rewrite an acceptance already recorded for that version", async () => {
    transactionGet.mockResolvedValue({ exists: () => true });
    runTransaction.mockImplementation(async (_firestore, callback) => callback({
      get: transactionGet,
      set: transactionSet
    }));

    await recordRequiredLegalAcceptance({} as Firestore, "user-1");

    expect(transactionSet).not.toHaveBeenCalled();
  });
});
