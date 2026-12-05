import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ChevronDown, Printer } from "lucide-react";
import { getLegalDocument, legalDocuments } from "./legalDocuments";

export function LegalDocumentPage() {
  const { documentId, version } = useParams();
  const document = getLegalDocument(documentId, version);

  if (!document) {
    return (
      <main className="app-shell grid min-h-screen place-items-center bg-canvas px-5 text-ink">
        <section className="max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <h1 className="page-title text-navy">Document not found</h1>
          <p className="mt-3 text-sm text-slate-600">This legal document is not available.</p>
          <Link className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-blue-700" to="/">
            <ArrowLeft size={16} aria-hidden="true" /> Return to InternshipOS
          </Link>
        </section>
      </main>
    );
  }

  return (
    <div className="app-shell legal-document min-h-screen bg-canvas text-ink">
      <header className="app-topbar legal-document__header border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Link className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-blue-800" to="/" aria-label="Return to InternshipOS">
            <ArrowLeft size={16} aria-hidden="true" /> InternshipOS
          </Link>
          <button
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            type="button"
            onClick={() => window.print()}
          >
            <Printer size={16} aria-hidden="true" /> Print
          </button>
        </div>
      </header>

      <main className="legal-document__main mx-auto grid max-w-6xl gap-8 px-5 py-8 sm:px-8 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-12 lg:py-12">
        <aside className="legal-document__contents hidden self-start rounded-2xl border border-slate-200 bg-white p-5 lg:sticky lg:top-20 lg:block lg:max-h-[calc(100svh-5rem)] lg:overflow-y-auto" aria-label="Document contents">
          <h2 className="text-sm font-semibold text-navy">On this page</h2>
          <nav className="mt-3 grid gap-1">
            {document.sections.map((section) => (
              <a className="min-h-9 text-[13px] leading-5 text-slate-600 hover:text-blue-800" key={section.id} href={`#${section.id}`}>
                {section.title}
              </a>
            ))}
          </nav>
          <RelatedDocuments document={document} />
        </aside>

        <article className="min-w-0 rounded-2xl border border-slate-200 bg-white px-5 py-7 sm:px-9 sm:py-10">
          <div className="legal-document__badges flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className={`rounded-full px-3 py-1 ${document.status === "published" ? "bg-emerald-100 text-emerald-900" : "bg-amber-100 text-amber-900"}`}>
              {document.status === "published" ? "PUBLISHED · EFFECTIVE" : "DRAFT · NOT EFFECTIVE"}
            </span>
            <span className="text-slate-500">Version {document.version}</span>
          </div>
          <h1 className="page-title mt-4 text-navy">{document.title}</h1>
          <p className="page-description mt-3">{document.summary}</p>
          <dl className="legal-document__meta mt-6 grid grid-cols-2 gap-x-4 gap-y-3 border-y border-slate-200 py-4 text-[13px] sm:gap-4">
            <div><dt className="font-semibold text-slate-700">Effective date</dt><dd className="mt-1 text-slate-600">{document.effectiveDate}</dd></div>
            <div><dt className="font-semibold text-slate-700">Publication date</dt><dd className="mt-1 text-slate-600">{document.publicationDate ?? "Not published"}</dd></div>
            <div><dt className="font-semibold text-slate-700">Last updated</dt><dd className="mt-1 text-slate-600">{document.lastUpdated}</dd></div>
            <div><dt className="font-semibold text-slate-700">Change summary</dt><dd className="mt-1 text-slate-600">{document.changeSummary}</dd></div>
          </dl>

          <section className="legal-document__overview mt-6 rounded-xl border p-4 sm:p-5" aria-labelledby="legal-document-overview">
            <h2 className="text-base font-semibold text-navy" id="legal-document-overview">At a glance</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">A quick guide to the full document below.</p>
            <ul className="mt-3 grid gap-2 pl-5 text-sm leading-6 text-slate-700">
              {document.highlights.map((highlight) => <li key={highlight}>{highlight}</li>)}
            </ul>
          </section>

          <details className="legal-document__mobile-contents group mt-6 rounded-xl border border-slate-200 bg-slate-50 p-3 lg:hidden">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-lg text-sm font-semibold text-navy focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
              <span>On this page</span>
              <span className="ml-auto text-xs font-medium text-slate-500">{document.sections.length} sections</span>
              <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <nav className="mt-2 grid divide-y divide-slate-200" aria-label="Document sections">
              {document.sections.map((section) => (
                <a className="flex min-h-11 items-center py-2 text-[13px] leading-5 text-slate-600 hover:text-blue-800" key={section.id} href={`#${section.id}`}>
                  {section.title}
                </a>
              ))}
            </nav>
          </details>

          <div className="legal-document__body mt-8 grid gap-7">
            {document.sections.map((section) => (
              <section key={section.id} id={section.id} className="scroll-mt-20">
                <h2 className="font-display text-xl font-semibold text-navy">{section.title}</h2>
                {section.paragraphs.map((paragraph) => (
                  <p className="mt-3 text-base leading-7 text-slate-700" key={paragraph}>{paragraph}</p>
                ))}
                {section.bullets && (
                  <ul className="mt-3 list-disc space-y-2 pl-5 text-base leading-7 text-slate-700">
                    {section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
                  </ul>
                )}
              </section>
            ))}
          </div>

          <details className="legal-document__mobile-related group mt-8 rounded-xl border border-slate-200 p-3 lg:hidden">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-lg text-sm font-semibold text-navy focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
              <span>Related documents</span>
              <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <RelatedDocumentLinks document={document} />
          </details>

          <footer className="legal-document__footer mt-10 border-t border-slate-200 pt-5 text-xs leading-5 text-slate-500">
            <p>{document.title} · version {document.version} · {document.lastUpdated}</p>
            <nav className="mt-3 flex flex-wrap gap-x-4 gap-y-2" aria-label="All legal documents">
              {Object.values(legalDocuments).map((item) => (
                <Link className="inline-flex min-h-11 items-center text-[13px] text-blue-700 hover:underline" key={item.id} to={`/legal/${item.id}`}>{item.title}</Link>
              ))}
            </nav>
          </footer>
        </article>
      </main>
    </div>
  );
}

function RelatedDocuments({ document }: { document: NonNullable<ReturnType<typeof getLegalDocument>> }) {
  return (
    <div className="mt-5 border-t border-slate-200 pt-4">
      <h2 className="text-sm font-semibold text-navy">Related documents</h2>
      <RelatedDocumentLinks document={document} />
    </div>
  );
}

function RelatedDocumentLinks({ document }: { document: NonNullable<ReturnType<typeof getLegalDocument>> }) {
  return (
    <nav className="mt-2 grid gap-1" aria-label="Related legal documents">
      {document.relatedDocumentIds.map((id) => (
        <Link className="inline-flex min-h-11 items-center text-[13px] text-blue-700 hover:underline" key={id} to={`/legal/${id}`}>
          {legalDocuments[id]?.title ?? id}
        </Link>
      ))}
    </nav>
  );
}
