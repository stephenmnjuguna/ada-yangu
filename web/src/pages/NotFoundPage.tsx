import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <section aria-labelledby="not-found-heading" className="mx-auto w-full max-w-sm">
      <h1 id="not-found-heading" className="text-xl font-bold text-stone-950">
        Page not found
      </h1>
      <p className="mt-2 text-base text-stone-800">
        This page does not exist, or the link may be old.
      </p>
      <p className="mt-4">
        <Link
          to="/login"
          className="font-semibold text-emerald-900 underline focus:outline-none focus:ring-2 focus:ring-emerald-700"
        >
          Go to sign in
        </Link>
      </p>
    </section>
  );
}
