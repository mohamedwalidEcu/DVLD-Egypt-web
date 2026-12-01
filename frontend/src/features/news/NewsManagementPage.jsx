import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Edit3,
  EyeOff,
  Globe,
  Newspaper,
  Pin,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { EmptyState } from '../../components/data-display/EmptyState.jsx';
import { ErrorState } from '../../components/data-display/ErrorState.jsx';
import { StatusBadge } from '../../components/data-display/StatusBadge.jsx';
import { FileDropzone } from '../../components/forms/FileDropzone.jsx';
import { RichTextEditor } from '../../components/forms/RichTextEditor.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody } from '../../components/ui/Card.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { PERMISSIONS } from '../../constants/permissions.js';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { formatCairoDateTime } from '../../lib/formatters/dates.js';
import { pickLocalized } from '../../lib/formatters/localizedField.js';
import { useAuthStore } from '../../stores/auth.store.js';

const API_ORIGIN = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1').replace(
  /\/api\/v1\/?$/,
  ''
);

const EMPTY_FORM = {
  titleAr: '',
  titleEn: '',
  summaryAr: '',
  summaryEn: '',
  contentAr: '',
  contentEn: '',
  coverFileId: null,
  coverAltAr: '',
  coverAltEn: '',
  isPinned: false,
};

export function NewsManagementPage() {
  const { t } = useTranslation();
  const { language } = useLocale();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);

  const canManage = hasPermission(PERMISSIONS.NEWS_MANAGE);
  const canPublish = hasPermission(PERMISSIONS.NEWS_PUBLISH);

  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [langTab, setLangTab] = useState('ar');
  const [formState, setFormState] = useState(EMPTY_FORM);

  const queryParams = new URLSearchParams();
  if (statusFilter) queryParams.set('status', statusFilter);
  if (search.trim()) queryParams.set('q', search.trim());

  const newsQuery = useQuery({
    queryKey: ['news', 'admin', { statusFilter, search }],
    queryFn: () => apiRequest(`${API_ENDPOINTS.NEWS}?${queryParams.toString()}`),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['news'] });
    queryClient.invalidateQueries({ queryKey: ['public', 'news'] });
  };

  const uploadCoverMutation = useMutation({
    mutationFn: (file) => {
      const fd = new FormData();
      fd.append('file', file);
      return apiRequest(API_ENDPOINTS.NEWS_COVER, { method: 'POST', body: fd });
    },
    onSuccess: (res) => {
      setFormState((s) => ({ ...s, coverFileId: res.data.fileId }));
    },
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const body = {
        title: {
          ar: formState.titleAr.trim(),
          en: formState.titleEn.trim() || undefined,
        },
        summary: {
          ar: formState.summaryAr.trim(),
          en: formState.summaryEn.trim() || undefined,
        },
        content: {
          ar: formState.contentAr,
          en: formState.contentEn || undefined,
        },
        coverImage: formState.coverFileId
          ? {
              fileId: formState.coverFileId,
              alt: {
                ar: formState.coverAltAr.trim() || undefined,
                en: formState.coverAltEn.trim() || undefined,
              },
            }
          : null,
        isPinned: Boolean(formState.isPinned),
      };
      if (editingId) {
        return apiRequest(API_ENDPOINTS.NEWS_BY_ID(editingId), { method: 'PATCH', body });
      }
      return apiRequest(API_ENDPOINTS.NEWS, { method: 'POST', body });
    },
    onSuccess: () => {
      setEditorOpen(false);
      setEditingId(null);
      invalidate();
    },
  });

  const publishMutation = useMutation({
    mutationFn: ({ id, publish }) =>
      apiRequest(publish ? API_ENDPOINTS.NEWS_PUBLISH(id) : API_ENDPOINTS.NEWS_UNPUBLISH(id), {
        method: 'POST',
        body: publish ? {} : undefined,
      }),
    onSuccess: invalidate,
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => apiRequest(API_ENDPOINTS.NEWS_BY_ID(id), { method: 'DELETE' }),
    onSuccess: invalidate,
  });

  const openCreate = () => {
    setEditingId(null);
    setLangTab('ar');
    setFormState(EMPTY_FORM);
    saveMutation.reset();
    setEditorOpen(true);
  };

  const openEdit = (article) => {
    setEditingId(article.id);
    setLangTab('ar');
    setFormState({
      titleAr: article.title?.ar || '',
      titleEn: article.title?.en || '',
      summaryAr: article.summary?.ar || '',
      summaryEn: article.summary?.en || '',
      contentAr: article.content?.ar || '',
      contentEn: article.content?.en || '',
      coverFileId: article.coverImage?.fileId || null,
      coverAltAr: article.coverImage?.alt?.ar || '',
      coverAltEn: article.coverImage?.alt?.en || '',
      isPinned: Boolean(article.isPinned),
    });
    saveMutation.reset();
    setEditorOpen(true);
  };

  const articles = newsQuery.data?.data || [];
  const activeContent = langTab === 'ar' ? formState.contentAr : formState.contentEn;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-fg">{t('admin:news.title')}</h1>
          <p className="mt-1 text-sm text-fg-secondary">{t('admin:news.subtitle')}</p>
        </div>
        {canManage ? (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            {t('admin:news.createBtn')}
          </Button>
        ) : null}
      </div>

      <Card>
        <CardBody className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 max-w-2xl">
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-3.5 h-4 w-4 text-fg-muted" />
              <Input
                className="ps-9"
                placeholder={t('admin:news.searchPlaceholder')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">{t('admin:news.allStatuses')}</option>
              <option value="draft">{t('status.draft')}</option>
              <option value="published">{t('status.published')}</option>
              <option value="unpublished">{t('status.unpublished')}</option>
            </Select>
          </div>

          {newsQuery.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : newsQuery.isError ? (
            <ErrorState error={newsQuery.error} onRetry={newsQuery.refetch} />
          ) : articles.length === 0 ? (
            <EmptyState />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-start text-sm">
                <thead>
                  <tr className="border-b border-border-subtle bg-surface-subtle text-xs font-semibold text-fg-secondary">
                    <th className="px-4 py-3 text-start">{t('admin:news.columns.title')}</th>
                    <th className="px-4 py-3 text-start">{t('admin:news.columns.status')}</th>
                    <th className="px-4 py-3 text-start">{t('admin:news.columns.pinned')}</th>
                    <th className="px-4 py-3 text-start">{t('admin:news.columns.publishedAt')}</th>
                    <th className="px-4 py-3 text-end">{t('admin:news.columns.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {articles.map((art) => (
                    <tr key={art.id} className="hover:bg-surface-subtle/60">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {art.coverImage?.url ? (
                            <img
                              src={`${API_ORIGIN}${art.coverImage.url}`}
                              alt=""
                              className="h-10 w-14 rounded-lg border border-border-subtle object-cover"
                            />
                          ) : (
                            <div className="flex h-10 w-14 items-center justify-center rounded-lg border border-border-subtle bg-surface-subtle text-fg-muted">
                              <Newspaper className="h-4 w-4" />
                            </div>
                          )}
                          <div>
                            <p className="font-semibold text-fg">
                              {pickLocalized(art.title, language)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={art.status} label={t(`status.${art.status}`)} />
                      </td>
                      <td className="px-4 py-3">
                        {art.isPinned ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-status-warning-bg px-2.5 py-0.5 text-xs font-medium text-accent">
                            <Pin className="h-3 w-3" />
                            {t('admin:news.actions.pin')}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-fg-muted">
                        {art.publishedAt ? formatCairoDateTime(art.publishedAt, language) : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {canManage ? (
                            <Button size="sm" variant="ghost" onClick={() => openEdit(art)}>
                              <Edit3 className="h-4 w-4" />
                            </Button>
                          ) : null}
                          {canPublish ? (
                            art.status === 'published' ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                loading={publishMutation.isPending}
                                onClick={() =>
                                  publishMutation.mutate({ id: art.id, publish: false })
                                }
                              >
                                <EyeOff className="h-3.5 w-3.5" />
                                {t('admin:news.actions.unpublish')}
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                loading={publishMutation.isPending}
                                onClick={() =>
                                  publishMutation.mutate({ id: art.id, publish: true })
                                }
                              >
                                <Globe className="h-3.5 w-3.5" />
                                {t('admin:news.actions.publish')}
                              </Button>
                            )
                          ) : null}
                          {canManage ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              loading={deleteMutation.isPending}
                              onClick={() => deleteMutation.mutate(art.id)}
                            >
                              <Trash2 className="h-4 w-4 text-status-danger-fg" />
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {editorOpen ? (
        <Modal
          open={editorOpen}
          onOpenChange={setEditorOpen}
          title={editingId ? t('admin:news.editTitle') : t('admin:news.createTitle')}
          maxWidth="max-w-3xl"
        >
          <form
            className="space-y-4 max-h-[75vh] overflow-y-auto pe-1"
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
          >
            {saveMutation.isError ? (
              <Alert tone="danger">{t(`errors:${saveMutation.error.code}`)}</Alert>
            ) : null}

            {/* AR / EN Tabs */}
            <div className="flex gap-2 border-b border-border-subtle pb-2">
              {['ar', 'en'].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setLangTab(tab)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    langTab === tab
                      ? 'bg-brand text-brand-fg'
                      : 'bg-surface-subtle text-fg-secondary hover:text-fg'
                  }`}
                >
                  {tab === 'ar' ? t('admin:news.form.arabicTab') : t('admin:news.form.englishTab')}
                </button>
              ))}
            </div>

            {langTab === 'ar' ? (
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="block text-sm font-medium text-fg">
                    {t('admin:news.form.titleAr')}
                  </label>
                  <Input
                    dir="rtl"
                    value={formState.titleAr}
                    onChange={(e) => setFormState((s) => ({ ...s, titleAr: e.target.value }))}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-sm font-medium text-fg">
                    {t('admin:news.form.summaryAr')}
                  </label>
                  <Input
                    dir="rtl"
                    value={formState.summaryAr}
                    onChange={(e) => setFormState((s) => ({ ...s, summaryAr: e.target.value }))}
                    required
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="block text-sm font-medium text-fg">
                    {t('admin:news.form.titleEn')}
                  </label>
                  <Input
                    dir="ltr"
                    className="text-start"
                    value={formState.titleEn}
                    onChange={(e) => setFormState((s) => ({ ...s, titleEn: e.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-sm font-medium text-fg">
                    {t('admin:news.form.summaryEn')}
                  </label>
                  <Input
                    dir="ltr"
                    className="text-start"
                    value={formState.summaryEn}
                    onChange={(e) => setFormState((s) => ({ ...s, summaryEn: e.target.value }))}
                  />
                </div>
              </div>
            )}

            {/* Visual WYSIWYG Rich-Text Editor */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-fg">
                {langTab === 'ar' ? t('admin:news.form.contentAr') : t('admin:news.form.contentEn')}
              </label>
              <RichTextEditor
                syncKey={`${editingId || 'new'}-${langTab}-${editorOpen ? 'open' : 'closed'}`}
                dir={langTab === 'ar' ? 'rtl' : 'ltr'}
                placeholder={t('admin:news.form.contentPlaceholder')}
                value={activeContent}
                onChange={(nextHtml) =>
                  setFormState((s) => ({
                    ...s,
                    [langTab === 'ar' ? 'contentAr' : 'contentEn']: nextHtml,
                  }))
                }
              />
            </div>

            {/* Cover Upload */}
            <div className="space-y-2 rounded-xl border border-border-subtle p-3">
              <p className="text-sm font-medium text-fg">{t('admin:news.form.coverUpload')}</p>
              {formState.coverFileId ? (
                <img
                  src={`${API_ORIGIN}${API_ENDPOINTS.PUBLIC_FILE_BY_ID(formState.coverFileId)}`}
                  alt=""
                  className="h-28 w-full rounded-lg border border-border-subtle object-cover"
                />
              ) : null}
              <FileDropzone
                accept="image/jpeg,image/png,image/webp"
                hint={t('documents.photoHint')}
                disabled={uploadCoverMutation.isPending}
                onFileSelected={(file) => uploadCoverMutation.mutate(file)}
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-fg">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-border-strong text-brand"
                checked={formState.isPinned}
                onChange={(e) => setFormState((s) => ({ ...s, isPinned: e.target.checked }))}
              />
              <span>{t('admin:news.form.pinLabel')}</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setEditorOpen(false)}>
                {t('actions.cancel')}
              </Button>
              <Button
                type="submit"
                disabled={!formState.titleAr.trim() || !formState.summaryAr.trim()}
                loading={saveMutation.isPending}
              >
                {t('actions.save')}
              </Button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
