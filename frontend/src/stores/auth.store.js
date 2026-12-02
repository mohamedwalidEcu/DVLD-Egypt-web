import { create } from 'zustand';

export const SESSION_HINT_KEY = 'dvld_session_hint';

function persistSessionHint(accountType) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (accountType) {
        window.localStorage.setItem(SESSION_HINT_KEY, accountType);
      } else {
        window.localStorage.removeItem(SESSION_HINT_KEY);
      }
    }
  } catch {
    // Ignore restricted storage environments
  }
}

export function readSessionHint() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(SESSION_HINT_KEY);
    }
  } catch {
    // Ignore restricted storage environments
  }
  return null;
}

/**
 * In-memory authentication session store.
 * Access tokens and permissions are NEVER persisted to localStorage.
 */
export const useAuthStore = create((set, get) => ({
  accessToken: null,
  user: null,
  permissions: new Set(),
  isBootstrapping: true,

  setSession({ accessToken, user }) {
    const permissions = new Set(user?.permissions || []);
    persistSessionHint(user?.accountType || null);
    set({
      accessToken: accessToken || null,
      user: user || null,
      permissions,
      isBootstrapping: false,
    });
  },

  clearSession() {
    persistSessionHint(null);
    set({
      accessToken: null,
      user: null,
      permissions: new Set(),
      isBootstrapping: false,
    });
  },

  setBootstrappingDone() {
    set({ isBootstrapping: false });
  },

  hasPermission(permissionKey) {
    return get().permissions.has(permissionKey);
  },

  hasAnyPermission(permissionKeys) {
    const perms = get().permissions;
    return permissionKeys.some((key) => perms.has(key));
  },
}));
