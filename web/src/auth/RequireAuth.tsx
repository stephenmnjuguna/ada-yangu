import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';

/**
 * Gate for signed-in pages. While the session check runs it shows a plain
 * loading line; without a user it redirects to /login and preserves the
 * intended path in location.state.from so login can send the user back.
 */
export function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <p role="status" className="text-base text-stone-800">
        Loading…
      </p>
    );
  }

  if (user === null) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
