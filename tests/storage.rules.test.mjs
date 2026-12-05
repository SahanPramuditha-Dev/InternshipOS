import { readFile } from "node:fs/promises";
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { getMetadata, ref, uploadBytes } from "firebase/storage";

const projectId = "demo-internshipos-storage-rules";
let testEnvironment;

before(async () => {
  const rules = await readFile(new URL("../storage.rules", import.meta.url), "utf8");
  testEnvironment = await initializeTestEnvironment({ projectId, storage: { rules } });
});

beforeEach(async () => {
  await testEnvironment.clearStorage();
});

after(async () => {
  await testEnvironment.cleanup();
});

test("skill evidence files are private to the owner and limited to safe types", async () => {
  const ownerStorage = testEnvironment.authenticatedContext("evidence-owner", { email_verified: true }).storage();
  const otherStorage = testEnvironment.authenticatedContext("evidence-other", { email_verified: true }).storage();
  const unverifiedStorage = testEnvironment.authenticatedContext("unverified-owner").storage();
  const path = "users/evidence-owner/internships/internship-1/skillEvidence/skill-1/evidence.pdf";
  const ownerRef = ref(ownerStorage, path);

  await assertSucceeds(uploadBytes(ownerRef, Uint8Array.from([1, 2, 3]), {
    contentType: "application/pdf"
  }));
  await assertSucceeds(getMetadata(ownerRef));
  await assertFails(getMetadata(ref(otherStorage, path)));
  await assertFails(uploadBytes(
    ref(ownerStorage, "users/evidence-owner/internships/internship-1/skillEvidence/skill-1/unsafe.html"),
    Uint8Array.from([1]),
    { contentType: "text/html" }
  ));
  await assertFails(uploadBytes(
    ref(otherStorage, "users/evidence-owner/internships/internship-1/skillEvidence/skill-1/foreign.pdf"),
    Uint8Array.from([1]),
    { contentType: "application/pdf" }
  ));
  await assertFails(uploadBytes(
    ref(unverifiedStorage, "users/unverified-owner/internships/internship-1/skillEvidence/skill-1/file.pdf"),
    Uint8Array.from([1]),
    { contentType: "application/pdf" }
  ));
  await assertFails(uploadBytes(
    ref(ownerStorage, "users/evidence-owner/internships/internship-1/skillEvidence/skill-1/large.pdf"),
    new Uint8Array(10 * 1024 * 1024 + 1),
    { contentType: "application/pdf" }
  ));
});

test("goal evidence files are owner-scoped and limited to supported types", async () => {
  const ownerStorage = testEnvironment.authenticatedContext("goal-evidence-owner", { email_verified: true }).storage();
  const otherStorage = testEnvironment.authenticatedContext("goal-evidence-other", { email_verified: true }).storage();
  const path = "users/goal-evidence-owner/internships/internship-1/goalEvidence/goal-1/evidence.pdf";
  const ownerRef = ref(ownerStorage, path);

  await assertSucceeds(uploadBytes(ownerRef, Uint8Array.from([1, 2, 3]), {
    contentType: "application/pdf"
  }));
  await assertSucceeds(getMetadata(ownerRef));
  await assertFails(getMetadata(ref(otherStorage, path)));
  await assertFails(uploadBytes(
    ref(ownerStorage, "users/goal-evidence-owner/internships/internship-1/goalEvidence/goal-1/unsafe.html"),
    Uint8Array.from([1]),
    { contentType: "text/html" }
  ));
});
