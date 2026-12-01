import { useAuthStore } from '../../stores/auth.store.js';
import { API_ENDPOINTS } from './endpoints.js';
import { refreshAccessToken } from './httpClient.js';

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';

/**
 * Fetches a private authenticated file as a temporary object URL and returns its MIME type.
 * Automatically refreshes an expired access token if needed.
 * Callers must call URL.revokeObjectURL(url) when finished.
 */
export async function fetchAuthenticatedFileBlobUrl(fileId) {
  if (!fileId) return null;

  let accessToken = useAuthStore.getState().accessToken;
  const currentAudience = useAuthStore.getState().user?.accountType;

  if (!accessToken) {
    accessToken = await refreshAccessToken(currentAudience);
    if (!accessToken) return null;
  }

  const doFetch = (token) =>
    fetch(`${BASE_URL}${API_ENDPOINTS.FILE_BY_ID(fileId)}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Requested-With': 'dvld-web',
      },
      credentials: 'include',
    });

  let res = await doFetch(accessToken);

  if (res.status === 401) {
    const refreshedToken = await refreshAccessToken(currentAudience);
    if (!refreshedToken) return null;
    res = await doFetch(refreshedToken);
  }

  if (!res.ok) return null;

  const blob = await res.blob();
  const headerType = res.headers.get('content-type') || '';
  const resolvedType =
    blob.type && blob.type !== 'application/octet-stream'
      ? blob.type
      : headerType || 'application/octet-stream';

  const normalizedBlob =
    resolvedType && blob.type !== resolvedType ? new Blob([blob], { type: resolvedType }) : blob;

  return {
    url: URL.createObjectURL(normalizedBlob),
    mimeType: resolvedType,
  };
}

/**
 * Forces a direct browser download of a private file (PDF/image) using the in-memory Bearer token.
 */
export async function downloadAuthenticatedFile(fileId, fileName = 'document') {
  const result = await fetchAuthenticatedFileBlobUrl(fileId);
  if (!result) return;

  const link = document.createElement('a');
  link.href = result.url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(result.url), 10_000);
}

export const openAuthenticatedFile = downloadAuthenticatedFile;
