import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit3, Plus, Shield, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { ErrorState } from '../../components/data-display/ErrorState.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '../../components/ui/Card.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { PERMISSIONS } from '../../constants/permissions.js';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { pickLocalized } from '../../lib/formatters/localizedField.js';
import { useAuthStore } from '../../stores/auth.store.js';

export function RolesManagementPage() {
  const { t } = useTranslation();
  const { language } = useLocale();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canManage = hasPermission(PERMISSIONS.ROLES_MANAGE);

  const [editingRole, setEditingRole] = useState(null);
  const [creating, setCreating] = useState(false);

  const rolesQuery = useQuery({
    queryKey: ['roles'],
    queryFn: () => apiRequest(API_ENDPOINTS.ROLES),
  });

  const permissionsQuery = useQuery({
    queryKey: ['permissions-catalog'],
    queryFn: () => apiRequest(API_ENDPOINTS.PERMISSIONS),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => apiRequest(API_ENDPOINTS.ROLE_BY_ID(id), { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['roles'] }),
  });

  const roles = rolesQuery.data?.data || [];
  const catalog = permissionsQuery.data?.data || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-fg">{t('admin:roles.title')}</h1>
          <p className="mt-1 text-sm text-fg-secondary">{t('admin:roles.subtitle')}</p>
        </div>
        {canManage ? (
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" />
            {t('admin:roles.createButton')}
          </Button>
        ) : null}
      </div>

      {deleteMutation.isError ? (
        <Alert tone="danger">{t(`errors:${deleteMutation.error.code}`)}</Alert>
      ) : null}

      {rolesQuery.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : rolesQuery.isError ? (
        <ErrorState error={rolesQuery.error} onRetry={rolesQuery.refetch} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {roles.map((role) => (
            <Card key={role.id}>
              <CardHeader
                title={
                  <span className="flex items-center gap-2">
                    <Shield className="h-4 w-4 text-brand" />
                    <span>{pickLocalized(role.name, language)}</span>
                  </span>
                }
                subtitle={pickLocalized(role.description, language)}
                action={
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      role.isSystem
                        ? 'bg-status-info-bg text-brand'
                        : 'bg-status-neutral-bg text-fg-secondary'
                    }`}
                  >
                    {role.isSystem
                      ? t('admin:roles.systemBadge')
                      : t('admin:roles.customBadge')}
                  </span>
                }
              />
              <CardBody className="flex items-center justify-between gap-4">
                <div className="text-xs text-fg-muted">
                  {t('admin:roles.permissionsCount', { count: role.permissions.length })}
                </div>
                {canManage ? (
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setEditingRole(role)}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      {t('actions.edit')}
                    </Button>
                    {!role.isSystem ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => deleteMutation.mutate(role.id)}
                      >
                        <Trash2 className="h-4 w-4 text-status-danger-fg" />
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      {creating || editingRole ? (
        <RoleEditorModal
          role={editingRole}
          catalog={catalog}
          language={language}
          onClose={() => {
            setCreating(false);
            setEditingRole(null);
          }}
          onSaved={() => {
            queryClient.invalidateQueries({ queryKey: ['roles'] });
            setCreating(false);
            setEditingRole(null);
          }}
        />
      ) : null}
    </div>
  );
}

function RoleEditorModal({ role, catalog, language, onClose, onSaved }) {
  const { t } = useTranslation();
  const isEdit = Boolean(role);

  const [code, setCode] = useState(role?.code || '');
  const [nameAr, setNameAr] = useState(role?.name?.ar || '');
  const [nameEn, setNameEn] = useState(role?.name?.en || '');
  const [selectedPerms, setSelectedPerms] = useState(() => new Set(role?.permissions || []));

  const grouped = useMemo(() => {
    const groups = {};
    for (const item of catalog) {
      if (!groups[item.group]) groups[item.group] = [];
      groups[item.group].push(item.key);
    }
    return Object.entries(groups);
  }, [catalog]);

  const mutation = useMutation({
    mutationFn: () => {
      const permissions = [...selectedPerms];
      if (isEdit) {
        return apiRequest(API_ENDPOINTS.ROLE_BY_ID(role.id), {
          method: 'PATCH',
          body: { name: { ar: nameAr, en: nameEn }, permissions },
        });
      }
      return apiRequest(API_ENDPOINTS.ROLES, {
        method: 'POST',
        body: { code, name: { ar: nameAr, en: nameEn }, permissions },
      });
    },
    onSuccess: onSaved,
  });

  const togglePerm = (key) => {
    setSelectedPerms((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <Modal
      open
      onOpenChange={onClose}
      maxWidth="max-w-3xl"
      title={
        isEdit
          ? t('admin:roles.modal.editTitle', { name: pickLocalized(role.name, language) })
          : t('admin:roles.modal.createTitle')
      }
    >
      <div className="space-y-5">
        {mutation.isError ? <Alert tone="danger">{t(`errors:${mutation.error.code}`)}</Alert> : null}

        <div className="grid gap-3 sm:grid-cols-3">
          {!isEdit ? (
            <div>
              <label className="mb-1 block text-xs font-medium text-fg-secondary">
                {t('admin:roles.modal.code')}
              </label>
              <Input
                dir="ltr"
                className="text-start font-mono-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </div>
          ) : null}
          <div>
            <label className="mb-1 block text-xs font-medium text-fg-secondary">
              {t('admin:roles.modal.nameAr')}
            </label>
            <Input value={nameAr} onChange={(e) => setNameAr(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-fg-secondary">
              {t('admin:roles.modal.nameEn')}
            </label>
            <Input dir="ltr" className="text-start" value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
          </div>
        </div>

        <div>
          <h4 className="mb-3 text-sm font-semibold text-fg">
            {t('admin:roles.modal.matrixTitle')}
          </h4>
          <div className="grid max-h-[45vh] gap-3 overflow-y-auto pe-1 sm:grid-cols-2">
            {grouped.map(([group, keys]) => (
              <div
                key={group}
                className="rounded-lg border border-border-subtle bg-surface-subtle p-3"
              >
                <p className="mb-2 text-xs font-bold uppercase text-brand font-mono-code">
                  {group}
                </p>
                <div className="space-y-1.5">
                  {keys.map((key) => (
                    <label
                      key={key}
                      className="flex cursor-pointer items-center gap-2 text-xs text-fg-secondary"
                    >
                      <input
                        type="checkbox"
                        checked={selectedPerms.has(key)}
                        onChange={() => togglePerm(key)}
                        className="h-3.5 w-3.5 accent-brand"
                      />
                      <span dir="ltr" className="font-mono-code">
                        {key}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
          <Button variant="secondary" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button
            loading={mutation.isPending}
            disabled={!nameAr || !nameEn || (!isEdit && !code)}
            onClick={() => mutation.mutate()}
          >
            {t('admin:roles.modal.save')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
