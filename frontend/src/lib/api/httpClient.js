import i18n from '../../i18n/index.js';
import { useAuthStore } from '../../stores/auth.store.js';
import { API_ENDPOINTS } from './endpoints.js';

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';

export class ApiError extends Error {
  constructor({ status, code, message, details = [], requestId = null }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code || 'INTERNAL_ERROR';
    this.details = details;
    this.requestId = requestId;
  }
}

let refreshInFlightPromise = null;

/**
 * Single-flight refresh call: concurrent 401 responses await the same refresh request.
 */
export async function refreshAccessToken(audienceHint = undefined) {
  if (refreshInFlightPromise) {
    return refreshInFlightPromise;
  }

  const query = audienceHint ? `?audience=${encodeURIComponent(audienceHint)}` : '';
  refreshInFlightPromise = (async () => {
    try {
      const response = await fetch(`${BASE_URL}${API_ENDPOINTS.AUTH_REFRESH}${query}`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'Accept-Language': i18n.language || 'ar',
          'X-Requested-With': 'dvld-web',
        },
      });

      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.success) {
        useAuthStore.getState().clearSession();
        return null;
      }

      useAuthStore.getState().setSession({
        accessToken: body.data.accessToken,
        user: body.data.user,
      });
      return body.data.accessToken;
    } catch {
      useAuthStore.getState().clearSession();
      return null;
    } finally {
      refreshInFlightPromise = null;
    }
  })();

  return refreshInFlightPromise;
}

export async function apiRequest(
  path,
  { method = 'GET', body = undefined, headers = {}, skipAuthRefresh = false } = {}
) {
  const sendFetch = async (tokenOverride) => {
    const token = tokenOverride ?? useAuthStore.getState().accessToken;
    const reqHeaders = {
      'Accept-Language': i18n.language || 'ar',
      'X-Requested-With': 'dvld-web',
      ...headers,
    };

    if (body !== undefined && !(body instanceof FormData)) {
      reqHeaders['Content-Type'] = 'application/json';
    }

    if (token) {
      reqHeaders.Authorization = `Bearer ${token}`;
    }

    return fetch(`${BASE_URL}${path}`, {
      method,
      credentials: 'include',
      headers: reqHeaders,
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    });
  };

  let response;
  try {
    response = await sendFetch();
  } catch {
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Network request failed',
    });
  }

  if (response.status === 204) {
    return { success: true, data: null };
  }

  let parsed = await response.json().catch(() => null);

  if (
    response.status === 401 &&
    parsed?.error?.code === 'TOKEN_EXPIRED' &&
    !skipAuthRefresh
  ) {
    const currentAudience = useAuthStore.getState().user?.accountType;
    const nextToken = await refreshAccessToken(currentAudience);
    if (nextToken) {
      response = await sendFetch(nextToken);
      if (response.status === 204) {
        return { success: true, data: null };
      }
      parsed = await response.json().catch(() => null);
    }
  }

  if (!response.ok || !parsed?.success) {
    throw new ApiError({
      status: response.status,
      code: parsed?.error?.code || 'INTERNAL_ERROR',
      message: parsed?.error?.message || 'Request failed',
      details: parsed?.error?.details || [],
      requestId: parsed?.error?.requestId || null,
    });
  }

  return parsed;
}
