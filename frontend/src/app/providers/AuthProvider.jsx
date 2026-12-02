import { useEffect } from 'react';
import { refreshAccessToken } from '../../lib/api/httpClient.js';
import { readSessionHint, useAuthStore } from '../../stores/auth.store.js';

function isProtectedPath(pathname) {
  if (pathname.startsWith('/portal')) return true;
  if (pathname.startsWith('/admin') && !pathname.startsWith('/admin/login')) return true;
  return false;
}

/**
 * Restores an existing session silently on app mount using the httpOnly refresh cookie
 * without blocking public routes on a full-screen auth spinner.
 */
export function AuthProvider({ children }) {
  const isBootstrapping = useAuthStore((s) => s.isBootstrapping);

  useEffect(() => {
    const pathname = window.location.pathname;
    const protectedRoute = isProtectedPath(pathname);
    const sessionHint = readSessionHint();
    const isAdminPath = pathname.startsWith('/admin');
    const audienceHint = isAdminPath ? 'staff' : sessionHint || 'citizen';

    if (!protectedRoute) {
      useAuthStore.getState().setBootstrappingDone();
      if (sessionHint) {
        refreshAccessToken(audienceHint);
      }
      return;
    }

    refreshAccessToken(audienceHint).finally(() => {
      useAuthStore.getState().setBootstrappingDone();
    });
  }, []);

  if (isBootstrapping) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-fg-secondary">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-border-strong border-t-brand" />
      </div>
    );
  }

  return children;
}
