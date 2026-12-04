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
  sections: LegalSection[];
  relatedDocumentIds: string[];
}

const reviewStatus = "Draft - not effective; qualified legal review required";
const lastUpdated = "2026-12-04";
const legalReviewSection: LegalSection = {
  id: "contact-and-review",
  title: "Contact and publication status",
  paragraphs: [
    "InternshipOS has not provided a verified legal contact address or business identity for publication. Do not treat this draft as a final policy or use it for public release until the responsible operator supplies contact details and obtains qualified legal review."
  ]
};

export const legalDocuments: Record<string, LegalDocument> = {
  terms: {
    id: "terms",
    title: "Terms of Service",
    publicationDate: null,
    version: "0.1.0",
    status: "draft",
    effectiveDate: reviewStatus,
    lastUpdated,
    changeSummary: "Initial draft for legal review.",
    summary: "Draft terms for using the InternshipOS internship workspace.",
    relatedDocumentIds: ["privacy", "acceptable-use", "disclaimers", "data-retention"],
    sections: [
      { id: "acceptance", title: "Acceptance of terms", paragraphs: ["These draft Terms describe proposed conditions for using InternshipOS. Creating an account is intended to require agreement to the applicable Terms and acknowledgement of the Privacy Policy. The final documents, version and effective date must be reviewed and published before public release."] },
      { id: "eligibility", title: "Eligibility and accounts", paragraphs: ["You must be legally able to use the service where you live. Provide accurate account information, verify your email address and keep your sign-in method secure. Do not share an account or impersonate another person."] },
      { id: "responsibilities", title: "Account responsibilities", paragraphs: ["You are responsible for activity performed through your account and for keeping your account details current. Tell the service operator through a verified support channel if you believe an account has been accessed without authorization; no public support contact has yet been configured."] },
      { id: "acceptable-use", title: "Acceptable and prohibited use", paragraphs: ["Use the service lawfully and only for personal internship planning and record keeping. The Acceptable Use Policy describes prohibited conduct and must be read with these Terms."] },
      { id: "user-content", title: "Your content and service license", paragraphs: ["You retain your rights in information you enter, subject to rights held by others. You give the service operator only the limited permission needed to store, secure, display and process that information to provide the features you request. The final scope, duration and legal basis of this permission require legal review. Do not enter employer-confidential, customer, health, financial or otherwise restricted information unless you are authorized to do so."] },
      { id: "intellectual-property", title: "Intellectual property", paragraphs: ["Rights in InternshipOS branding, application code and service materials belong to their respective owners; these Terms do not transfer those rights to users. Third-party marks and services remain the property of their respective owners. The operator must confirm its own ownership and license rights before publication."] },
      { id: "ai", title: "AI-assisted functionality", paragraphs: ["The current application code does not integrate an AI provider. If AI functionality is added, its data flows, providers, purposes, controls and limitations must be disclosed before activation and separately reviewed. Do not rely on automated output as professional, academic, employment or legal advice."] },
      { id: "communications", title: "Notifications and communications", paragraphs: ["The application supports in-app notifications and has optional email notification code that is disabled by default and may be enabled by deployment configuration. Account verification and password recovery messages are authentication communications. Marketing communications are not required to register and are not enabled by this draft."] },
      { id: "third-parties", title: "Third-party providers", paragraphs: ["The application uses Firebase Authentication, Cloud Firestore and Cloud Functions supplied through the configured Firebase project. Google sign-in and optional production App Check may involve Google services. Email delivery configuration and any downstream mail provider must be identified before release. See the Privacy Policy for current implementation notes."] },
      { id: "availability", title: "Availability and changes", paragraphs: ["The service is provided on an evolving basis. Features may change, become unavailable or be withdrawn. No uptime commitment or support response time has been established in this draft."] },
      { id: "suspension", title: "Suspension and termination", paragraphs: ["The operator may need to restrict access for security, legal or operational reasons. The final policy must describe notice, appeal and account-recovery procedures before public release. You may request account deletion through the current account controls."] },
      { id: "retention", title: "Retention and deletion", paragraphs: ["Account data is intended to remain while the account is active and to be removed through account deletion. Some operational records may persist for a limited period. The Data Retention Policy describes known implementation markers and unresolved provider/back-up periods; it is not a guarantee of deletion timing."] },
      { id: "disclaimers", title: "Disclaimers and liability", paragraphs: ["The application is a personal organization tool, not an employer system, academic record, attendance authority, legal adviser or guarantee of internship outcomes. The final warranty exclusions, liability limits and mandatory consumer protections require qualified legal review and cannot be finalized in this draft."] },
      { id: "changes", title: "Changes to these terms", paragraphs: ["Policy documents are versioned in the application source. Material changes should be published with a new version and, where required, presented for renewed acceptance. Previously recorded acceptance versions are retained separately; this draft does not state that a material-change process is production-ready."] },
      { id: "governing-law", title: "Governing law and disputes", paragraphs: ["The governing law, competent courts, dispute procedure and any required consumer notices have not been determined. These terms must not be published as effective until qualified counsel confirms the appropriate provisions."] },
      legalReviewSection
    ]
  },
  privacy: {
    id: "privacy",
    title: "Privacy Policy",
    publicationDate: null,
    version: "0.1.0",
    status: "draft",
    effectiveDate: reviewStatus,
    lastUpdated,
    changeSummary: "Initial draft for legal review.",
    summary: "Draft description of personal information and current application data flows.",
    relatedDocumentIds: ["terms", "cookies", "data-retention", "disclaimers"],
    sections: [
      { id: "scope", title: "Status and scope", paragraphs: ["This is a draft based on the current source code, not a final legal notice. The configured Firebase project, hosting, contracts, retention settings and production environment must be checked before release."] },
      { id: "information", title: "Information handled", paragraphs: ["The application may process account name and email, Firebase account identifiers and provider details; internship and supervisor/coordinator contact information; journal entries and reflections; tasks, activity history, attendance sessions and breaks; structured skill assessments, goals, daily focus selections, weekly reflections, scheduled events and supervisor feedback; learning records entered in journal/activity text; notification records and preferences; and profile preferences such as timezone and theme. Passwords are submitted to Firebase Authentication for verification and are not intentionally persisted in the application's own profile or application-managed browser storage."] },
      { id: "purpose", title: "Purposes and processing", paragraphs: ["Information is used to authenticate accounts, create a private user workspace, save and display internship records, calculate workday progress, manage tasks and attendance, provide notifications, support account export and deletion, and protect the service. In-app records are scoped to a user ID in Firestore and protected by owner-based rules."] },
      { id: "content-types", title: "Sensitive and optional content", paragraphs: ["Journal entries, supervisor feedback, internship details and attendance can be sensitive in context. The current application does not implement document uploads or an AI provider. It does not initialize Firebase Analytics in the inspected source. These statements describe the current code only and must be rechecked against deployment configuration and future changes."] },
      { id: "providers", title: "Storage and service providers", paragraphs: ["Account authentication and application records are handled through the Firebase services configured for this deployment, including Firebase Authentication, Cloud Firestore and Cloud Functions. Functions are configured for us-central1; the Firestore data location and hosting provider are not declared in this repository. Optional production App Check can load Google's reCAPTCHA provider when configured. Optional notification email delivery writes queued mail records; the downstream delivery provider is not identified in this repository."] },
      { id: "transfers", title: "International processing", paragraphs: ["The Firebase project location, hosting region and downstream email provider determine where data is processed. Those deployment details are not available in the source repository, so this draft cannot confirm data residency or international transfer arrangements. Verify provider contracts, project locations and applicable safeguards before release."] },
      { id: "browser-data", title: "Browser and device information", paragraphs: ["The application stores the appearance preference in browser localStorage. Firebase Authentication uses its selected browser persistence mode: session-only by default for sign-in, or local persistence when a user selects Remember me. React Query caching is configured in memory. No application IndexedDB store, offline draft store, service worker or analytics initialization was found in the inspected source. Browser and provider logs may still exist outside application control; their collection and retention need confirmation."] },
      { id: "rights-and-controls", title: "Access, correction, export and deletion", paragraphs: ["Current account controls allow profile edits, a version 7 JSON export of profile, internship records, objectives, responsibilities, contacts, milestones, journal, activities, tasks, attendance, skills, goals, daily focus, weekly reflections, events, supervisor feedback and notifications, and a recent-authentication-protected deletion request. Export coverage must be checked as schemas evolve. Deletion recursively removes the user's Firestore document tree, queued notification email records and Firebase Authentication user; no Firebase Storage integration was found. Backup, provider-log and authentication retention after deletion are not specified here."] },
      { id: "security", title: "Security safeguards", paragraphs: ["The current implementation uses Firebase Authentication, verified-email checks for private Firestore access, user-scoped Firestore rules, server-side account deletion with recent authentication, and optional production App Check configuration. These controls reduce risk but do not guarantee security. A deployment security review and incident-response process are still required."] },
      { id: "legal-basis", title: "Privacy law and complaints", paragraphs: ["The document is intended for review against Sri Lanka's Personal Data Protection Act No. 9 of 2022 and Act No. 22 of 2025. Applicable commencement orders, roles, legal bases, rights procedures, cross-border requirements and complaint channels must be verified by qualified Sri Lankan counsel at release time. No regulator or complaint contact has been supplied."] },
      legalReviewSection
    ]
  },
  cookies: {
    id: "cookies",
    title: "Cookies and Local Storage Policy",
    publicationDate: null,
    version: "0.1.0",
    status: "draft",
    effectiveDate: reviewStatus,
    lastUpdated,
    changeSummary: "Initial draft for legal review.",
    summary: "Draft inventory of browser persistence used by the current application.",
    relatedDocumentIds: ["privacy", "terms", "data-retention"],
    sections: [
      { id: "authentication", title: "Authentication persistence", paragraphs: ["Firebase Authentication manages sign-in state. The application explicitly selects session persistence by default and local persistence only when the user chooses Remember me. Firebase may use browser storage mechanisms to maintain this state; inspect the deployed SDK behavior and browser storage before publication. Passwords are not stored in application-managed localStorage."] },
      { id: "local-storage", title: "Local storage and preferences", paragraphs: ["The theme preference is stored in localStorage under the application theme key. React Query data is kept in memory with a configured garbage-collection window and is not persisted to localStorage or IndexedDB by this application."] },
      { id: "indexeddb", title: "IndexedDB and offline data", paragraphs: ["No application IndexedDB database, offline draft feature or service worker cache was found in the current source. Firebase SDK internals and browser behavior must be checked in the production build."] },
      { id: "cookies", title: "Cookies and essential operation", paragraphs: ["The application does not explicitly set application cookies in the inspected code. Firebase, Google sign-in, hosting or optional reCAPTCHA may use cookies or similar technologies. A production network/storage inventory is required to identify their names, purposes, durations and providers."] },
      { id: "optional-tracking", title: "Optional analytics and tracking", paragraphs: ["No analytics SDK is initialized by the current application source. If optional analytics or tracking is introduced, it must be disclosed and appropriate controls must be implemented before activation."] },
      legalReviewSection
    ]
  },
  "data-retention": {
    id: "data-retention",
    title: "Data Retention and Deletion",
    publicationDate: null,
    version: "0.1.0",
    status: "draft",
    effectiveDate: reviewStatus,
    lastUpdated,
    changeSummary: "Initial draft for legal review.",
    summary: "Known retention and deletion behavior in the current application, with unresolved periods clearly identified.",
    relatedDocumentIds: ["privacy", "terms", "cookies"],
    sections: [
      { id: "active-accounts", title: "Active account records", paragraphs: ["Profile, internship, journal, task, activity, attendance, skill, goal, daily-focus, weekly-reflection, event and feedback records are retained while stored in the user's Firestore workspace, until the user removes individual supported records or requests account deletion. No inactivity-based account expiry is implemented."] },
      { id: "notifications", title: "Notifications and mail queue", paragraphs: ["In-app notification documents are created with a 90-day expiresAt marker; notification counter events also use a 90-day marker. Queued notification email documents use a 30-day marker. Actual deletion depends on configured Firestore TTL policies, which must be verified in the deployed Firebase project. Account deletion explicitly removes queued notification email records for that user."] },
      { id: "deleted-records", title: "Deleted records", paragraphs: ["Some journal and activity records use soft-deletion markers and may remain in revision history until account deletion. The application does not document a separate purge schedule for these records."] },
      { id: "uploaded-files", title: "Uploaded files", paragraphs: ["The current source contains no Firebase Storage integration or document-upload feature. Internship logoURL values may reference externally hosted images; the application does not control the retention of those external resources. Reassess this policy before adding uploads."] },
      { id: "account-deletion", title: "Account deletion", paragraphs: ["The deletion callable requires a verified account, recent authentication (within five minutes) and explicit DELETE confirmation. It recursively deletes the Firestore user tree, associated queued notification email documents and the Firebase Authentication user. The callable is retryable after partial failure, but external provider data and backups are not covered by the current implementation."] },
      { id: "backups-logs", title: "Backups, logs and authentication records", paragraphs: ["Backup retention, Firestore recovery procedures, Firebase operational log retention and post-deletion authentication metadata retention are controlled by deployment/provider settings not present in this repository. No duration is asserted here. Configure and document these periods before public release."] },
      legalReviewSection
    ]
  },
  "acceptable-use": {
    id: "acceptable-use",
    title: "Acceptable Use Policy",
    publicationDate: null,
    version: "0.1.0",
    status: "draft",
    effectiveDate: reviewStatus,
    lastUpdated,
    changeSummary: "Initial draft for legal review.",
    summary: "Draft expectations for safe and lawful use of InternshipOS.",
    relatedDocumentIds: ["terms", "privacy", "disclaimers"],
    sections: [
      { id: "permitted-use", title: "Permitted use", paragraphs: ["Use InternshipOS to organize your own internship information, work reflections, tasks, attendance and learning records, subject to your employer's and educational institution's rules."] },
      { id: "lawful-use", title: "Lawful use and authorization", paragraphs: ["Only enter information you have a right and authorization to provide. Do not upload or enter another person's sensitive information without an appropriate basis and permission. The current app has no file-upload feature."] },
      { id: "restricted-information", title: "Restricted information", paragraphs: ["Do not store passwords, access tokens, customer records, trade secrets, regulated data, confidential employer information or personal data about others unless the responsible organization has authorized this use and suitable safeguards are in place."] },
      { id: "prohibited-conduct", title: "Prohibited conduct", paragraphs: ["The following conduct is prohibited:"], bullets: ["Do not attempt to access another user's account or data.", "Do not interfere with, probe, overload or bypass application security.", "Do not use the service for unlawful, deceptive, abusive or harmful activity.", "Do not submit malware, unsolicited content or material that infringes another person's rights."] },
      { id: "enforcement", title: "Reporting and enforcement", paragraphs: ["The service currently has no published abuse-reporting or appeal contact. Monitoring, investigation, notice and enforcement procedures must be established before public release."] },
      legalReviewSection
    ]
  },
  disclaimers: {
    id: "disclaimers",
    title: "Disclaimers",
    publicationDate: null,
    version: "0.1.0",
    status: "draft",
    effectiveDate: reviewStatus,
    lastUpdated,
    changeSummary: "Initial draft for legal review.",
    summary: "Draft explanation of service scope and limitations.",
    relatedDocumentIds: ["terms", "privacy", "acceptable-use"],
    sections: [
      { id: "not-professional-advice", title: "Not professional advice", paragraphs: ["InternshipOS is an organizational tool. It does not provide legal, employment, academic, medical, financial or safety advice, and its records are not an official employer or university system of record."] },
      { id: "accuracy", title: "User-entered information", paragraphs: ["Users are responsible for the accuracy and appropriateness of their entries. Progress calculations and summaries are provided for convenience and may not match employer, school or payroll records."] },
      { id: "availability", title: "Availability and data loss", paragraphs: ["Cloud services, networks and browser storage can fail or change. Export important information and follow employer and school recordkeeping requirements. The service has no published service-level or backup-recovery commitment."] },
      { id: "automated-features", title: "Automated and third-party features", paragraphs: ["The current code does not integrate an AI provider. Google sign-in, Firebase services, optional App Check and configured email delivery depend on third-party systems. Their availability and terms are separate from this application."] },
      { id: "legal-limits", title: "Legal limitations", paragraphs: ["Any warranty, liability, governing-law and consumer-rights language must be reviewed by qualified counsel. This draft does not waive rights that cannot lawfully be waived."] },
      legalReviewSection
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
