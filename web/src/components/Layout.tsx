import { Outlet } from 'react-router-dom';

export function Layout() {
  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:bg-white focus:px-3 focus:py-2 focus:text-emerald-900 focus:underline"
      >
        Skip to main content
      </a>
      <header className="border-b-4 border-emerald-800 bg-emerald-900 text-white">
        <div className="mx-auto w-full max-w-3xl px-4 py-4">
          <p className="text-2xl font-bold leading-tight">AdaYangu</p>
          <p className="text-sm text-emerald-100">
            School Fee Micro-payment &amp; Tracking System
          </p>
        </div>
      </header>
      <main id="main-content" className="mx-auto w-full max-w-3xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
