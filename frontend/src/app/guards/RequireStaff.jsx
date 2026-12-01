import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ACCOUNT_TYPES } from '../../constants/permissions.js';
import { useAuthStore } from '../../stores/auth.store.js';

export function RequireStaff() {
  const user = useAuthStore((s) => s.user);
  const location = useLocation();

  if (!user) {
    return (
      <Navigate to={`/admin/login?redirect=${encodeURIComponent(location.pathname)}`} replace />
    );
  }

  if (user.accountType !== ACCOUNT_TYPES.STAFF) {
    return <Navigate to="/portal" replace />;
  }

  if (user.mustChangePassword && location.pathname !== '/admin/login') {
    return <Navigate to="/admin/login" replace />;
  }

  return <Outlet />;
}
