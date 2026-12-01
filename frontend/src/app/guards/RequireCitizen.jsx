import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ACCOUNT_TYPES } from '../../constants/permissions.js';
import { useAuthStore } from '../../stores/auth.store.js';

export function RequireCitizen() {
  const user = useAuthStore((s) => s.user);
  const location = useLocation();

  if (!user) {
    return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname)}`} replace />;
  }

  if (user.accountType !== ACCOUNT_TYPES.CITIZEN) {
    return <Navigate to="/admin" replace />;
  }

  return <Outlet />;
}
