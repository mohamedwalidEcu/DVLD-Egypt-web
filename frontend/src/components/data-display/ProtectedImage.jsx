import { User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchAuthenticatedFileBlobUrl } from '../../lib/api/fileDownload.js';
import { useAuthStore } from '../../stores/auth.store.js';

/**
 * Fetches a private file using the in-memory Bearer token (with automatic refresh)
 * and renders an object URL without leaking access tokens in query strings.
 */
export function ProtectedImage({ fileId, alt = '', className = '' }) {
  const accessToken = useAuthStore((s) => s.accessToken);
  const [objectUrl, setObjectUrl] = useState(null);

  useEffect(() => {
    if (!fileId) {
      setObjectUrl(null);
      return undefined;
    }

    let cancelled = false;
    let createdUrl = null;

    fetchAuthenticatedFileBlobUrl(fileId)
      .then((result) => {
        if (!result) return;
        if (cancelled) {
          URL.revokeObjectURL(result.url);
          return;
        }
        createdUrl = result.url;
        setObjectUrl(createdUrl);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [fileId, accessToken]);

  if (!objectUrl) {
    return (
      <div
        className={`flex items-center justify-center rounded-xl border border-border-subtle bg-surface-subtle text-fg-muted ${className}`}
      >
        <User className="h-10 w-10" />
      </div>
    );
  }

  return <img src={objectUrl} alt={alt} className={`object-cover ${className}`} />;
}
