import { Navigate, Outlet } from 'react-router-dom';
import { ACCOUNT_TYPES } from '../../constants/permissions.js';
import { useAuthStore } from '../../stores/auth.store.js';

export function GuestOnly() {
  const user = useAuthStore((s) => s.user);

  if (user) {
    if (user.accountType === ACCOUNT_TYPES.STAFF && !user.mustChangePassword) {
      return <Navigate to="/admin" replace />;
    }
    if (user.accountType === ACCOUNT_TYPES.CITIZEN) {
      return <Navigate to="/portal" replace />;
    }
  }

  return <Outlet />;
}
