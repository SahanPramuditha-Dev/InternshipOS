import type { Firestore } from "firebase/firestore";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hasCurrentLegalAcceptance, recordRequiredLegalAcceptance } from "./legalConsent";

const {
  documentReference,
  runTransaction,
  serverTimestamp,
  collection,
  getDocs,
  transactionGet,
  transactionSet
} = vi.hoisted(() => ({
  documentReference: vi.fn((...segments: unknown[]) => segments.slice(1).join("/")),
  collection: vi.fn((...segments: unknown[]) => segments.slice(1).join("/")),
  getDocs: vi.fn(),
  runTransaction: vi.fn(),
  serverTimestamp: vi.fn(() => "server-timestamp"),
  transactionGet: vi.fn(),
  transactionSet: vi.fn()
}));

vi.mock("firebase/firestore", () => ({
  collection,
  doc: documentReference,
  getDocs,
  runTransaction,
  serverTimestamp
}));

afterEach(() => {
  vi.clearAllMocks();
});

describe("legal acceptance records", () => {
  it("requires acceptance of each currently published document", async () => {
    const firestore = {} as Firestore;
    getDocs.mockResolvedValue({ docs: [] });

    expect(await hasCurrentLegalAcceptance(firestore, "user-1")).toBe(false);
    expect(collection).toHaveBeenCalledWith(firestore, "users", "user-1", "legalAcceptances");
  });

  it("accepts records matching every currently published document version", async () => {
    getDocs.mockResolvedValue({
      docs: [
        {
          data: () => ({
            userId: "user-1",
            documentId: "terms",
            documentVersion: "0.1.0",
            consentType: "terms_acceptance",
            acceptedAt: { toDate: () => new Date("2026-12-05T00:00:00.000Z") }
          })
        },
        {
          data: () => ({
            userId: "user-1",
            documentId: "privacy",
            documentVersion: "0.1.0",
            consentType: "privacy_acknowledgement",
            acceptedAt: { toDate: () => new Date("2026-12-05T00:00:00.000Z") }
          })
        }
      ]
    });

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
