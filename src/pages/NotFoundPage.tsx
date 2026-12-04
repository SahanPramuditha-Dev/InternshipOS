import { Link } from "react-router-dom";

export function NotFoundPage() {
  return (
    <main className="grid min-h-screen place-items-center px-6 text-center">
      <div>
        <p className="text-sm font-semibold tracking-[0.16em] text-blue-700">404</p>
        <h1 className="mt-3 font-display text-3xl font-semibold text-navy">This page isn’t here yet.</h1>
        <p className="mt-3 text-sm text-slate-600">The address may be wrong, or this part of your workspace is still being built.</p>
        <Link className="mt-6 inline-flex min-h-10 items-center rounded-lg bg-accent-action px-4 text-sm font-semibold text-accent-contrast hover:bg-accent-action-hover" to="/">
          Back to the start
        </Link>
      </div>
    </main>
  );
}
