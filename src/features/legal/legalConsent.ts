import type { Firestore, Timestamp } from "firebase/firestore";
import { requiredRegistrationDocuments } from "./legalDocuments";

export interface LegalAcceptance {
  userId: string;
  documentId: string;
  documentVersion: string;
  consentType: "terms_acceptance" | "privacy_acknowledgement";
  acceptedAt: Timestamp;
}

export async function recordRequiredLegalAcceptance(
  firestore: Firestore,
  userId: string
): Promise<void> {
  const sdk = await import("firebase/firestore");

  await sdk.runTransaction(firestore, async (transaction) => {
    const records = requiredRegistrationDocuments.map((document) => {
      const reference = sdk.doc(
        firestore,
        "users",
        userId,
        "legalAcceptances",
        `${document.id}-${document.version}`
      );
      return {
        reference,
        document,
        consentType: document.id === "terms" ? "terms_acceptance" : "privacy_acknowledgement"
      } as const;
    });
    const snapshots = await Promise.all(records.map(({ reference }) => transaction.get(reference)));

    records.forEach(({ reference, document, consentType }, index) => {
      if (snapshots[index]?.exists()) return;
      transaction.set(reference, {
        userId,
        documentId: document.id,
        documentVersion: document.version,
        consentType,
        acceptedAt: sdk.serverTimestamp()
      });
    });
  });
}

export async function hasCurrentLegalAcceptance(
  firestore: Firestore,
  userId: string
): Promise<boolean> {
  const requiredDocuments = requiredRegistrationDocuments.filter(
    (document) => document.status === "published"
  );
  if (requiredDocuments.length === 0) return true;

  const records = await listLegalAcceptances(firestore, userId);
  return requiredDocuments.every((document) => records.some((record) => (
    record.documentId === document.id
    && record.documentVersion === document.version
  )));
}

export async function listLegalAcceptances(
  firestore: Firestore,
  userId: string
): Promise<LegalAcceptance[]> {
  const sdk = await import("firebase/firestore");
  const records = await sdk.getDocs(
    sdk.collection(firestore, "users", userId, "legalAcceptances")
  );
  return records.docs.map((record) => {
    const data = record.data();
    if (
      data.userId !== userId
      || typeof data.documentId !== "string"
      || typeof data.documentVersion !== "string"
      || (data.consentType !== "terms_acceptance" && data.consentType !== "privacy_acknowledgement")
      || typeof data.acceptedAt?.toDate !== "function"
    ) {
      throw new Error("A legal acceptance record is invalid and could not be displayed.");
    }
    return {
      userId,
      documentId: data.documentId,
      documentVersion: data.documentVersion,
      consentType: data.consentType,
      acceptedAt: data.acceptedAt
    };
  });
}
