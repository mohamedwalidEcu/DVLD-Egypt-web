import { useEffect } from 'react';
import { refreshAccessToken } from '../../lib/api/httpClient.js';
import { useAuthStore } from '../../stores/auth.store.js';

/**
 * Restores an existing session silently on app mount using the httpOnly refresh cookie
 * without ever persisting access tokens to browser storage.
 */
export function AuthProvider({ children }) {
  const isBootstrapping = useAuthStore((s) => s.isBootstrapping);

  useEffect(() => {
    const isAdminPath = window.location.pathname.startsWith('/admin');
    const hint = isAdminPath ? 'staff' : 'citizen';

    refreshAccessToken(hint).finally(() => {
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
