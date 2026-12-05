import { Link } from "react-router-dom";

export function NotFoundPage() {
  return (
    <main className="app-shell grid min-h-screen place-items-center bg-canvas px-6 text-center text-ink">
      <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-surface p-8 shadow-sm">
        <p className="text-sm font-semibold tracking-[0.16em] text-blue-700">404</p>
        <h1 className="page-title mt-3 text-navy">Page not found.</h1>
        <p className="mt-3 text-sm text-slate-600">We couldn’t find the page you’re looking for. Check the address or return to the start.</p>
        <Link className="mt-6 inline-flex min-h-10 items-center rounded-lg bg-accent-action px-4 text-sm font-semibold text-accent-contrast hover:bg-accent-action-hover" to="/">
          Return home
        </Link>
      </section>
    </main>
  );
}
