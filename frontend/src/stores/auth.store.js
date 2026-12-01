import { create } from 'zustand';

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
    set({
      accessToken: accessToken || null,
      user: user || null,
      permissions,
      isBootstrapping: false,
    });
  },

  clearSession() {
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
