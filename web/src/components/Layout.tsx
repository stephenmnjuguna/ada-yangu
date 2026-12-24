import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setIsLoggingOut(false);
    }
  }

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-semibold text-white ${
      isActive ? 'underline underline-offset-4' : 'hover:underline'
    } focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-emerald-900`;

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:bg-white focus:px-3 focus:py-2 focus:text-emerald-900 focus:underline"
      >
        Skip to main content
      </a>
      <header className="border-b-4 border-emerald-800 bg-emerald-900 text-white">
        <div className="mx-auto flex w-full max-w-3xl flex-wrap items-start justify-between gap-3 px-4 py-4">
          <div>
            <p className="text-2xl font-bold leading-tight">AdaYangu</p>
            <p className="text-sm text-emerald-100">
              School Fee Micro-payment &amp; Tracking System
            </p>
          </div>
          {user !== null && (
            <div className="flex flex-wrap items-center gap-4">
              <nav aria-label="Main navigation" className="flex items-center gap-4">
                <NavLink to="/queue" className={navLinkClass}>
                  Payments
                </NavLink>
                <NavLink to="/retention" className={navLinkClass}>
                  Learner support
                </NavLink>
                <NavLink to="/sms-log" className={navLinkClass}>
                  SMS log
                </NavLink>
              </nav>
              <div className="flex items-center gap-3">
                <p className="text-sm font-semibold text-emerald-50">{user.name}</p>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                  aria-label={`Log out ${user.name}`}
                  className="border border-emerald-100 bg-emerald-800 px-3 py-2 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-white"
                >
                  {isLoggingOut ? 'Logging out…' : 'Logout'}
                </button>
              </div>
            </div>
          )}
        </div>
      </header>
      <main id="main-content" className="mx-auto w-full max-w-3xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}