import { Download, Eye } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  downloadAuthenticatedFile,
  fetchAuthenticatedFileBlobUrl,
} from '../../lib/api/fileDownload.js';
import { Alert } from '../ui/Alert.jsx';
import { Button } from '../ui/Button.jsx';
import { Modal } from '../ui/Modal.jsx';

export function DocumentActions({ file, title = '' }) {
  const { t } = useTranslation();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [previewData, setPreviewData] = useState(null);
  const [previewError, setPreviewError] = useState(false);
  const activeBlobUrlRef = useRef(null);

  const revokeCurrentBlob = () => {
    if (activeBlobUrlRef.current) {
      URL.revokeObjectURL(activeBlobUrlRef.current);
      activeBlobUrlRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      revokeCurrentBlob();
    };
  }, []);

  if (!file?.id) return null;

  const handleOpenPreview = async () => {
    revokeCurrentBlob();
    setPreviewData(null);
    setPreviewOpen(true);
    setLoadingPreview(true);
    setPreviewError(false);
    try {
      const result = await fetchAuthenticatedFileBlobUrl(file.id);
      if (!result) {
        setPreviewError(true);
      } else {
        activeBlobUrlRef.current = result.url;
        setPreviewData(result);
      }
    } catch {
      setPreviewError(true);
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleClosePreview = (open) => {
    setPreviewOpen(open);
    if (!open) {
      revokeCurrentBlob();
      setPreviewData(null);
    }
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadAuthenticatedFile(file.id, file.originalName || 'document');
    } finally {
      setDownloading(false);
    }
  };

  const isPdf =
    previewData?.mimeType?.includes('pdf') ||
    file.mimeType?.includes('pdf') ||
    file.originalName?.toLowerCase().endsWith('.pdf');

  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          size="sm"
          variant="secondary"
          type="button"
          onClick={handleOpenPreview}
          loading={loadingPreview}
        >
          <Eye className="h-3.5 w-3.5" />
          {t('documents.previewBtn')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          type="button"
          onClick={handleDownload}
          loading={downloading}
        >
          <Download className="h-3.5 w-3.5" />
          {t('documents.downloadBtn')}
        </Button>
      </div>

      <Modal
        open={previewOpen}
        onOpenChange={handleClosePreview}
        title={title || file.originalName || t('documents.previewBtn')}
        maxWidth="max-w-3xl"
      >
        <div className="space-y-4">
          {loadingPreview ? (
            <div className="flex h-64 items-center justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-border-strong border-t-brand" />
            </div>
          ) : previewError || !previewData ? (
            <Alert tone="danger">{t('states.errorTitle')}</Alert>
          ) : isPdf ? (
            <iframe
              src={previewData.url}
              title={file.originalName || 'Document Preview'}
              className="h-[70vh] w-full rounded-xl border border-border-subtle bg-white"
            />
          ) : (
            <div className="flex max-h-[70vh] items-center justify-center overflow-auto rounded-xl border border-border-subtle bg-surface-subtle p-3">
              <img
                src={previewData.url}
                alt={title || file.originalName || ''}
                onError={() => setPreviewError(true)}
                className="max-h-[65vh] w-auto rounded-lg object-contain"
              />
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              type="button"
              onClick={handleDownload}
              loading={downloading}
            >
              <Download className="h-4 w-4" />
              {t('documents.downloadBtn')}
            </Button>
            <Button type="button" onClick={() => handleClosePreview(false)}>
              {t('actions.close')}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
