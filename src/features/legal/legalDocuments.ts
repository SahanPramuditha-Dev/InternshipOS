export interface LegalSection {
  id: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface LegalDocument {
  id: string;
  title: string;
  version: string;
  status: "draft" | "published";
  effectiveDate: string;
  publicationDate: string | null;
  lastUpdated: string;
  changeSummary: string;
  summary: string;
  highlights: string[];
  sections: LegalSection[];
  relatedDocumentIds: string[];
}

const effectiveDate = "2026-12-05";
const lastUpdated = effectiveDate;

export const legalDocuments: Record<string, LegalDocument> = {
  terms: {
    id: "terms",
    title: "Terms of Service",
    publicationDate: effectiveDate,
    version: "0.1.0",
    status: "published",
    effectiveDate,
    lastUpdated,
    changeSummary: "Initial publication.",
    summary: "Terms for using the InternshipOS internship workspace.",
    highlights: [
      "Explains account eligibility and user responsibilities.",
      "Covers acceptable use, user content and service providers.",
      "Describes account deletion and service limitations."
    ],
    relatedDocumentIds: ["privacy", "acceptable-use", "disclaimers", "data-retention"],
    sections: [
      { id: "acceptance", title: "Acceptance of terms", paragraphs: ["These Terms describe conditions for using InternshipOS. Creating an account requires agreement to these Terms and acknowledgement of the Privacy Policy."] },
      { id: "eligibility", title: "Eligibility and accounts", paragraphs: ["You must be legally able to use the service where you live. Provide accurate account information, verify your email address and keep your sign-in method secure. Do not share an account or impersonate another person."] },
      { id: "responsibilities", title: "Account responsibilities", paragraphs: ["You are responsible for activity performed through your account and for keeping your account details current. Tell the service operator through a verified support channel if you believe an account has been accessed without authorization; no public support contact has yet been configured."] },
      { id: "acceptable-use", title: "Acceptable and prohibited use", paragraphs: ["Use the service lawfully and only for personal internship planning and record keeping. The Acceptable Use Policy describes prohibited conduct and must be read with these Terms."] },
      { id: "user-content", title: "Your content and service license", paragraphs: ["You retain your rights in information you enter, subject to rights held by others. You give the service operator only the limited permission needed to store, secure, display and process that information to provide the features you request. Do not enter employer-confidential, customer, health, financial or otherwise restricted information unless you are authorized to do so."] },
      { id: "intellectual-property", title: "Intellectual property", paragraphs: ["Rights in InternshipOS branding, application code and service materials belong to their respective owners; these Terms do not transfer those rights to users. Third-party marks and services remain the property of their respective owners."] },
      { id: "ai", title: "AI-assisted functionality", paragraphs: ["The current application code does not integrate an AI provider. If AI functionality is added, its data flows, providers, purposes, controls and limitations must be disclosed before activation and separately reviewed. Do not rely on automated output as professional, academic, employment or legal advice."] },
      { id: "communications", title: "Notifications and communications", paragraphs: ["The application supports in-app notifications and has optional email notification code that is disabled by default and may be enabled by deployment configuration. Account verification and password recovery messages are authentication communications. Marketing communications are not required to register and are not enabled."] },
      { id: "third-parties", title: "Third-party providers", paragraphs: ["The application uses Firebase Authentication, Cloud Firestore and Cloud Functions supplied through the configured Firebase project. Google sign-in and optional production App Check may involve Google services. See the Privacy Policy for current implementation notes."] },
      { id: "availability", title: "Availability and changes", paragraphs: ["The service is provided on an evolving basis. Features may change, become unavailable or be withdrawn. No uptime commitment or support response time has been established."] },
      { id: "suspension", title: "Suspension and termination", paragraphs: ["The operator may need to restrict access for security, legal or operational reasons. You may request account deletion through the current account controls."] },
      { id: "retention", title: "Retention and deletion", paragraphs: ["Account data is intended to remain while the account is active and to be removed through account deletion. Some operational records may persist for a limited period. The Data Retention Policy describes known implementation markers and unresolved provider/back-up periods; it is not a guarantee of deletion timing."] },
      { id: "disclaimers", title: "Disclaimers and liability", paragraphs: ["The application is a personal organization tool, not an employer system, academic record, attendance authority, legal adviser or guarantee of internship outcomes."] },
      { id: "changes", title: "Changes to these terms", paragraphs: ["Policy documents are versioned in the application source. Material changes should be published with a new version and, where required, presented for renewed acceptance. Previously recorded acceptance versions are retained separately."] },
      { id: "governing-law", title: "Governing law and disputes", paragraphs: ["The governing law, competent courts, dispute procedure and any required consumer notices are not specified in these Terms."] }
    ]
  },
  privacy: {
    id: "privacy",
    title: "Privacy Policy",
    publicationDate: effectiveDate,
    version: "0.1.0",
    status: "published",
    effectiveDate,
    lastUpdated,
    changeSummary: "Initial publication.",
    summary: "Information about personal data and current application data flows.",
    highlights: [
      "Summarizes account, internship and activity data the app may process.",
      "Explains Firebase, browser storage and account controls.",
      "Notes provider, backup and retention details that depend on deployment."
    ],
    relatedDocumentIds: ["terms", "cookies", "data-retention", "disclaimers"],
    sections: [
      { id: "scope", title: "Scope", paragraphs: ["This Privacy Policy describes the information and data flows handled by the current application. Service providers, deployment settings and contracts may affect how information is processed."] },
      {
        id: "information",
        title: "Information handled",
        paragraphs: ["The application may process:"],
        bullets: [
          "Account name and email, Firebase account identifiers and provider details.",
          "Internship details and supervisor or coordinator contact information.",
          "Journal entries, reflections, tasks, activity history, attendance sessions and breaks.",
          "Skill assessments, goals, daily focus selections, weekly reflections, scheduled events and supervisor feedback.",
          "Learning records entered in journal or activity text, notification records and preferences, and profile preferences such as timezone and theme.",
          "Passwords are submitted to Firebase Authentication for verification and are not intentionally persisted in the application's own profile or application-managed browser storage."
        ]
      },
      { id: "purpose", title: "Purposes and processing", paragraphs: ["Information is used to authenticate accounts, create a private user workspace, save and display internship records, calculate workday progress, manage tasks and attendance, record skills and learning, store optional skill-evidence attachments, provide notifications, support account export and deletion, and protect the service. In-app records and evidence files use user-scoped Firebase paths and owner-based rules."] },
      { id: "content-types", title: "Sensitive and optional content", paragraphs: ["Journal entries, supervisor feedback, internship details, attendance and uploaded evidence can be sensitive in context. Skills & Learning accepts optional evidence attachments in supported image, PDF, plain-text and DOCX formats, up to 10 MiB per file. The current application does not use a paid AI provider or initialize Firebase Analytics in the inspected source. These statements describe the code only and must be checked against deployment configuration and future changes."] },
      { id: "providers", title: "Storage and service providers", paragraphs: ["Account authentication, application records and optional evidence files are handled through the Firebase services configured for this deployment, including Firebase Authentication, Cloud Firestore, Firebase Storage and Cloud Functions. Functions are configured for us-central1; the Firestore/Storage data location and hosting provider are not declared in this repository. Optional production App Check can load Google's reCAPTCHA provider when configured. Optional notification email delivery writes queued mail records; the downstream delivery provider is not identified in this repository."] },
      { id: "transfers", title: "International processing", paragraphs: ["The Firebase project location, hosting region and downstream email provider determine where data is processed. Data residency and international transfer arrangements depend on those deployment locations and applicable safeguards."] },
      {
        id: "browser-data",
        title: "Browser and device information",
        paragraphs: ["The application stores the appearance preference and daily-journal recovery drafts in browser localStorage; it also keeps journal drafts in sessionStorage for tab recovery. Pending offline journal, task and attendance changes are stored in localStorage with the originating user and internship identifiers."],
        bullets: [
          "Journal recovery drafts are scoped by user, internship and date, and are cleared after a successful cloud save. Offline mutations are replayed only when the same user and internship are active; pending changes remain on the device until synchronized.",
          "Firebase Authentication uses session persistence by default, or local persistence when a user selects Remember me.",
          "React Query caching is in memory. No application IndexedDB database, service worker or analytics initialization was found in the inspected source.",
          "Browser and provider logs may exist outside application control; their collection and retention need confirmation."
        ]
      },
      {
        id: "rights-and-controls",
        title: "Access, correction, export and deletion",
        paragraphs: ["Current account controls allow profile edits, a version 11 JSON export, and recent-authentication-protected deletion requests."],
        bullets: [
          "The export covers profile, internship records, objectives, responsibilities, contacts, milestones, journal, activities, tasks, attendance, skills and assessment/evidence metadata, learning activities and paths, goals, daily focus, weekly reflections, events, supervisor feedback and notifications. Uploaded file bytes are not bundled; coverage must be checked as schemas evolve.",
          "Deletion removes the user's Storage objects when a bucket is configured, recursively removes the Firestore document tree and associated queued notification email records, then deletes the Firebase Authentication user. Deployment behavior and backups remain governed by provider settings.",
          "Backup, provider-log and authentication retention after deletion are not specified here."
        ]
      },
      { id: "security", title: "Security safeguards", paragraphs: ["The current implementation uses Firebase Authentication, verified-email checks for private Firestore access, user-scoped Firestore rules, server-side account deletion with recent authentication, and optional production App Check configuration. These controls reduce risk but do not guarantee security. A deployment security review and incident-response process are still required."] },
      { id: "legal-basis", title: "Privacy law and complaints", paragraphs: ["This Policy is intended to be read with applicable data protection laws, including Sri Lanka's Personal Data Protection Act No. 9 of 2022 and Act No. 22 of 2025. No regulator or complaint contact has been supplied."] }
    ]
  },
  cookies: {
    id: "cookies",
    title: "Cookies and Local Storage Policy",
    publicationDate: effectiveDate,
    version: "0.1.0",
    status: "published",
    effectiveDate,
    lastUpdated,
    changeSummary: "Initial publication.",
    summary: "Inventory of browser persistence used by the current application.",
    highlights: [
      "Explains sign-in persistence and Remember me.",
      "Lists browser storage for appearance settings and journal recovery.",
      "Notes cookies and tracking that may depend on providers."
    ],
    relatedDocumentIds: ["privacy", "terms", "data-retention"],
    sections: [
      { id: "authentication", title: "Authentication persistence", paragraphs: ["Firebase Authentication manages sign-in state. The application explicitly selects session persistence by default and local persistence only when the user chooses Remember me. Firebase may use browser storage mechanisms to maintain this state; exact behavior depends on the deployed SDK and browser. Passwords are not stored in application-managed localStorage."] },
      { id: "local-storage", title: "Local storage and preferences", paragraphs: ["The theme preference is stored in localStorage under the application theme key. Journal recovery drafts are stored in localStorage and sessionStorage under a user-, internship- and date-specific key. Pending journal, task and attendance mutations are stored in localStorage with their originating user and internship identifiers. The app only retries queued mutations when that same workspace is active. React Query data is kept in memory and is not persisted to IndexedDB."] },
      { id: "indexeddb", title: "IndexedDB and offline data", paragraphs: ["No application IndexedDB database or service worker cache is used. The journal editor keeps unsaved drafts in localStorage and sessionStorage for recovery; when offline, journal, task and attendance changes are queued in localStorage and retried after connectivity returns for the same signed-in user and internship. These browser records are not a cloud backup and may be removed by the user or browser. Firebase SDK internals and browser behavior may vary by production configuration."] },
      { id: "cookies", title: "Cookies and essential operation", paragraphs: ["The application does not explicitly set application cookies in the inspected code. Firebase, Google sign-in, hosting or optional reCAPTCHA may use cookies or similar technologies. A production network/storage inventory is required to identify their names, purposes, durations and providers."] },
      { id: "optional-tracking", title: "Optional analytics and tracking", paragraphs: ["No analytics SDK is initialized by the current application source. If optional analytics or tracking is introduced, it must be disclosed and appropriate controls must be implemented before activation."] },
    ]
  },
  "data-retention": {
    id: "data-retention",
    title: "Data Retention and Deletion",
    publicationDate: effectiveDate,
    version: "0.1.0",
    status: "published",
    effectiveDate,
    lastUpdated,
    changeSummary: "Initial publication.",
    summary: "Known retention and deletion behavior in the current application, with unresolved periods clearly identified.",
    highlights: [
      "Explains how records remain and how account deletion works.",
      "Notes notification and email expiry markers that depend on deployment.",
      "Identifies unspecified backup, log and provider retention periods."
    ],
    relatedDocumentIds: ["privacy", "terms", "cookies"],
    sections: [
      { id: "active-accounts", title: "Active account records", paragraphs: ["Profile, internship, journal, task, activity, attendance, skill, goal, daily-focus, weekly-reflection, event and feedback records are retained while stored in the user's Firestore workspace, until the user removes individual supported records or requests account deletion. No inactivity-based account expiry is implemented."] },
      { id: "notifications", title: "Notifications and mail queue", paragraphs: ["In-app notification documents are created with a 90-day expiresAt marker; notification counter events also use a 90-day marker. Queued notification email documents use a 30-day marker. Actual deletion depends on configured Firestore TTL policies, which must be verified in the deployed Firebase project. Account deletion explicitly removes queued notification email records for that user."] },
      { id: "deleted-records", title: "Deleted records", paragraphs: ["Some journal and activity records use soft-deletion markers and may remain in revision history until account deletion. The application does not document a separate purge schedule for these records."] },
      { id: "uploaded-files", title: "Uploaded files", paragraphs: ["Skills & Learning can store optional evidence files in Firebase Storage under a user- and skill-scoped path. Storage Rules require a verified owner, limit file types and cap each upload at 10 MiB. JSON account exports include the evidence metadata and storage path but not file bytes. Account deletion removes files beneath the user's Storage prefix when a bucket is configured. Internship logoURL values may still reference externally hosted images whose retention the application does not control."] },
      { id: "account-deletion", title: "Account deletion", paragraphs: ["The deletion callable requires a verified account, recent authentication (within five minutes) and explicit DELETE confirmation. It removes the user's Firebase Storage objects when a bucket is configured, recursively deletes the Firestore user tree and associated queued notification email documents, then deletes the Firebase Authentication user. The callable is retryable after partial failure, but external provider data and backups are not covered by the current implementation."] },
      { id: "backups-logs", title: "Backups, logs and authentication records", paragraphs: ["Backup retention, Firestore recovery procedures, Firebase operational log retention and post-deletion authentication metadata retention are controlled by deployment/provider settings not present in this repository. No duration is asserted here."] }
    ]
  },
  "acceptable-use": {
    id: "acceptable-use",
    title: "Acceptable Use Policy",
    publicationDate: effectiveDate,
    version: "0.1.0",
    status: "published",
    effectiveDate,
    lastUpdated,
    changeSummary: "Initial publication.",
    summary: "Expectations for safe and lawful use of InternshipOS.",
    highlights: [
      "Describes permitted use for personal internship organization.",
      "Explains information authorization and restrictions.",
      "Lists prohibited conduct and reporting-contact availability."
    ],
    relatedDocumentIds: ["terms", "privacy", "disclaimers"],
    sections: [
      { id: "permitted-use", title: "Permitted use", paragraphs: ["Use InternshipOS to organize your own internship information, work reflections, tasks, attendance and learning records, subject to your employer's and educational institution's rules."] },
      { id: "lawful-use", title: "Lawful use and authorization", paragraphs: ["Only enter information you have a right and authorization to provide. Skills & Learning supports optional evidence file uploads. Do not upload or enter another person's sensitive information, confidential employer material or restricted content unless you have an appropriate basis, permission and safeguards."] },
      { id: "restricted-information", title: "Restricted information", paragraphs: ["Do not store passwords, access tokens, customer records, trade secrets, regulated data, confidential employer information or personal data about others unless the responsible organization has authorized this use and suitable safeguards are in place."] },
      { id: "prohibited-conduct", title: "Prohibited conduct", paragraphs: ["The following conduct is prohibited:"], bullets: ["Do not attempt to access another user's account or data.", "Do not interfere with, probe, overload or bypass application security.", "Do not use the service for unlawful, deceptive, abusive or harmful activity.", "Do not submit malware, unsolicited content or material that infringes another person's rights."] },
      { id: "enforcement", title: "Reporting and enforcement", paragraphs: ["The service currently has no published abuse-reporting or appeal contact."] }
    ]
  },
  disclaimers: {
    id: "disclaimers",
    title: "Disclaimers",
    publicationDate: effectiveDate,
    version: "0.1.0",
    status: "published",
    effectiveDate,
    lastUpdated,
    changeSummary: "Initial publication.",
    summary: "Explanation of service scope and limitations.",
    highlights: [
      "Clarifies that the app is not professional advice or an official record.",
      "Explains limits on user-entered data and progress summaries.",
      "Describes availability and third-party service limitations."
    ],
    relatedDocumentIds: ["terms", "privacy", "acceptable-use"],
    sections: [
      { id: "not-professional-advice", title: "Not professional advice", paragraphs: ["InternshipOS is an organizational tool. It does not provide legal, employment, academic, medical, financial or safety advice, and its records are not an official employer or university system of record."] },
      { id: "accuracy", title: "User-entered information", paragraphs: ["Users are responsible for the accuracy and appropriateness of their entries. Progress calculations and summaries are provided for convenience and may not match employer, school or payroll records."] },
      { id: "availability", title: "Availability and data loss", paragraphs: ["Cloud services, networks and browser storage can fail or change. Export important information and follow employer and school recordkeeping requirements. The service has no published service-level or backup-recovery commitment."] },
      { id: "automated-features", title: "Automated and third-party features", paragraphs: ["The current code does not integrate an AI provider. Google sign-in, Firebase services, optional App Check and configured email delivery depend on third-party systems. Their availability and terms are separate from this application."] },
      { id: "legal-limits", title: "Legal limitations", paragraphs: ["This document does not waive rights that cannot lawfully be waived."] }
    ]
  }
};

// Keep prior records in this list when adding a new version; acceptance history links to exact versions.
export const legalDocumentVersions: readonly LegalDocument[] = Object.values(legalDocuments);

export function getLegalDocument(
  documentId: string | undefined,
  version?: string
): LegalDocument | null {
  if (!documentId) return null;
  if (!version) return legalDocuments[documentId] ?? null;
  return legalDocumentVersions.find((document) => (
    document.id === documentId && document.version === version
  )) ?? null;
}

export const requiredRegistrationDocuments = [
  legalDocuments.terms,
  legalDocuments.privacy
] as const;
