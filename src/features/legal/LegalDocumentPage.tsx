import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Printer } from "lucide-react";
import { getLegalDocument, legalDocuments } from "./legalDocuments";

export function LegalDocumentPage() {
  const { documentId, version } = useParams();
  const document = getLegalDocument(documentId, version);

  if (!document) {
    return (
      <main className="app-shell grid min-h-screen place-items-center bg-canvas px-5 text-ink">
        <section className="max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <h1 className="font-display text-2xl font-semibold text-navy">Document not found</h1>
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
          <Link className="inline-flex items-center gap-2 text-sm font-semibold text-blue-800" to="/" aria-label="Return to InternshipOS">
            <ArrowLeft size={16} aria-hidden="true" /> InternshipOS
          </Link>
          <button
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            type="button"
            onClick={() => window.print()}
          >
            <Printer size={16} aria-hidden="true" /> Print
          </button>
        </div>
      </header>

      <main className="legal-document__main mx-auto grid max-w-6xl gap-8 px-5 py-8 sm:px-8 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-12 lg:py-12">
        <aside className="legal-document__contents self-start rounded-2xl border border-slate-200 bg-white p-5 lg:sticky lg:top-6" aria-label="Document contents">
          <h2 className="text-sm font-semibold text-navy">On this page</h2>
          <nav className="mt-3 grid gap-2">
            {document.sections.map((section) => (
              <a className="text-xs leading-5 text-slate-600 hover:text-blue-800" key={section.id} href={`#${section.id}`}>
                {section.title}
              </a>
            ))}
          </nav>
          <div className="mt-5 border-t border-slate-200 pt-4">
            <h2 className="text-sm font-semibold text-navy">Related documents</h2>
            <nav className="mt-3 grid gap-2">
              {document.relatedDocumentIds.map((id) => (
                <Link className="text-xs text-blue-700 hover:underline" key={id} to={`/legal/${id}`}>
                  {legalDocuments[id]?.title ?? id}
                </Link>
              ))}
            </nav>
          </div>
        </aside>

        <article className="min-w-0 rounded-2xl border border-slate-200 bg-white px-5 py-7 sm:px-9 sm:py-10">
          <div className="legal-document__badges flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-900">DRAFT - NOT EFFECTIVE</span>
            <span className="text-slate-500">Version {document.version}</span>
          </div>
          <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight text-navy sm:text-4xl">{document.title}</h1>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">{document.summary}</p>
          <dl className="legal-document__meta mt-6 grid gap-3 border-y border-slate-200 py-4 text-xs sm:grid-cols-2">
            <div><dt className="font-semibold text-slate-700">Effective date</dt><dd className="mt-1 text-slate-600">{document.effectiveDate}</dd></div>
            <div><dt className="font-semibold text-slate-700">Publication date</dt><dd className="mt-1 text-slate-600">{document.publicationDate ?? "Not published"}</dd></div>
            <div><dt className="font-semibold text-slate-700">Last updated</dt><dd className="mt-1 text-slate-600">{document.lastUpdated}</dd></div>
            <div><dt className="font-semibold text-slate-700">Change summary</dt><dd className="mt-1 text-slate-600">{document.changeSummary}</dd></div>
          </dl>
          <p className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
            This document is a draft generated from the current application implementation. It is not effective and must receive qualified legal review and verified operator contact details before public release.
          </p>

          <div className="legal-document__body mt-8 grid gap-8">
            {document.sections.map((section) => (
              <section key={section.id} id={section.id} className="scroll-mt-6">
                <h2 className="font-display text-xl font-semibold text-navy">{section.title}</h2>
                {section.paragraphs.map((paragraph) => (
                  <p className="mt-3 text-sm leading-7 text-slate-700" key={paragraph}>{paragraph}</p>
                ))}
                {section.bullets && (
                  <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-700">
                    {section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
                  </ul>
                )}
              </section>
            ))}
          </div>

          <footer className="legal-document__footer mt-10 border-t border-slate-200 pt-5 text-xs leading-5 text-slate-500">
            <p>{document.title} · version {document.version} · {document.lastUpdated}</p>
            <nav className="mt-3 flex flex-wrap gap-x-4 gap-y-2" aria-label="All legal documents">
              {Object.values(legalDocuments).map((item) => (
                <Link className="text-blue-700 hover:underline" key={item.id} to={`/legal/${item.id}`}>{item.title}</Link>
              ))}
            </nav>
          </footer>
        </article>
      </main>
    </div>
  );
}
