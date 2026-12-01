import * as Tabs from '@radix-ui/react-tabs';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { MoneyDisplay } from '../../components/forms/MoneyDisplay.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody } from '../../components/ui/Card.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { PERMISSIONS } from '../../constants/permissions.js';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { pickLocalized } from '../../lib/formatters/localizedField.js';
import { useAuthStore } from '../../stores/auth.store.js';

export function ConfigurationPage() {
  const { t } = useTranslation();
  const { language } = useLocale();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);

  const canEditAppTypes = hasPermission(PERMISSIONS.APPLICATION_TYPES_UPDATE);
  const canEditClasses = hasPermission(PERMISSIONS.LICENSE_CLASSES_UPDATE);
  const canEditTests = hasPermission(PERMISSIONS.TEST_TYPES_UPDATE);
  const canEditSettings = hasPermission(PERMISSIONS.SETTINGS_MANAGE);

  const [savedNotice, setSavedNotice] = useState(false);

  const appTypesQuery = useQuery({
    queryKey: ['config', 'application-types'],
    queryFn: () => apiRequest(API_ENDPOINTS.APPLICATION_TYPES),
  });
  const classesQuery = useQuery({
    queryKey: ['config', 'license-classes'],
    queryFn: () => apiRequest(API_ENDPOINTS.LICENSE_CLASSES),
  });
  const testTypesQuery = useQuery({
    queryKey: ['config', 'test-types'],
    queryFn: () => apiRequest(API_ENDPOINTS.TEST_TYPES),
  });
  const settingsQuery = useQuery({
    queryKey: ['config', 'settings'],
    queryFn: () => apiRequest(API_ENDPOINTS.SETTINGS),
    enabled: canEditSettings,
  });

  const notifySaved = () => {
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-fg">{t('admin:configuration.title')}</h1>
        <p className="mt-1 text-sm text-fg-secondary">{t('admin:configuration.subtitle')}</p>
      </div>

      {savedNotice ? <Alert tone="success">{t('admin:configuration.savedToast')}</Alert> : null}

      <Tabs.Root defaultValue="applicationTypes" className="space-y-4">
        <Tabs.List className="flex flex-wrap gap-2 border-b border-border-subtle pb-2">
          {['applicationTypes', 'licenseClasses', 'testTypes', ...(canEditSettings ? ['settings'] : [])].map(
            (tabKey) => (
              <Tabs.Trigger
                key={tabKey}
                value={tabKey}
                className="rounded-lg px-4 py-2 text-sm font-medium text-fg-secondary transition-colors data-[state=active]:bg-brand data-[state=active]:text-brand-fg"
              >
                {t(`admin:configuration.tabs.${tabKey}`)}
              </Tabs.Trigger>
            )
          )}
        </Tabs.List>

        <Tabs.Content value="applicationTypes">
          <ApplicationTypesTab
            query={appTypesQuery}
            canEdit={canEditAppTypes}
            language={language}
            onSaved={() => {
              queryClient.invalidateQueries({ queryKey: ['config', 'application-types'] });
              notifySaved();
            }}
          />
        </Tabs.Content>

        <Tabs.Content value="licenseClasses">
          <LicenseClassesTab
            query={classesQuery}
            canEdit={canEditClasses}
            language={language}
            onSaved={() => {
              queryClient.invalidateQueries({ queryKey: ['config', 'license-classes'] });
              notifySaved();
            }}
          />
        </Tabs.Content>

        <Tabs.Content value="testTypes">
          <TestTypesTab
            query={testTypesQuery}
            canEdit={canEditTests}
            language={language}
            onSaved={() => {
              queryClient.invalidateQueries({ queryKey: ['config', 'test-types'] });
              notifySaved();
            }}
          />
        </Tabs.Content>

        {canEditSettings ? (
          <Tabs.Content value="settings">
            <SettingsTab
              query={settingsQuery}
              language={language}
              onSaved={() => {
                queryClient.invalidateQueries({ queryKey: ['config', 'settings'] });
                notifySaved();
              }}
            />
          </Tabs.Content>
        ) : null}
      </Tabs.Root>
    </div>
  );
}

function ApplicationTypesTab({ query, canEdit, language, onSaved }) {
  const { t } = useTranslation();
  const [drafts, setDrafts] = useState({});

  const mutation = useMutation({
    mutationFn: ({ id, feeEgp, isOnlineEnabled }) =>
      apiRequest(API_ENDPOINTS.APPLICATION_TYPE_BY_ID(id), {
        method: 'PATCH',
        body: {
          feePiasters: Math.round(Number(feeEgp) * 100),
          isOnlineEnabled,
        },
      }),
    onSuccess: onSaved,
  });

  if (query.isLoading) return <Skeleton className="h-48 w-full" />;
  const items = query.data?.data || [];

  return (
    <Card>
      <CardBody className="divide-y divide-border-subtle">
        {mutation.isError ? (
          <Alert tone="danger" className="mb-3">
            {t(`errors:${mutation.error.code}`)}
          </Alert>
        ) : null}
        {items.map((item) => {
          const draft = drafts[item.id] ?? {
            feeEgp: String(item.feePiasters / 100),
            isOnlineEnabled: item.isOnlineEnabled,
          };

          return (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
            >
              <div className="min-w-[220px] flex-1">
                <p className="font-semibold text-fg">{pickLocalized(item.title, language)}</p>
                <p className="mt-0.5 text-xs text-fg-muted">
                  <MoneyDisplay piasters={item.feePiasters} />
                </p>
              </div>
              {canEdit ? (
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 text-xs text-fg-secondary">
                    <input
                      type="checkbox"
                      checked={draft.isOnlineEnabled}
                      onChange={(e) =>
                        setDrafts((p) => ({
                          ...p,
                          [item.id]: { ...draft, isOnlineEnabled: e.target.checked },
                        }))
                      }
                      className="h-4 w-4 accent-brand"
                    />
                    {t('admin:configuration.onlineEnabled')}
                  </label>
                  <Input
                    type="number"
                    min="0"
                    dir="ltr"
                    className="w-28 text-start font-mono-code"
                    value={draft.feeEgp}
                    onChange={(e) =>
                      setDrafts((p) => ({
                        ...p,
                        [item.id]: { ...draft, feeEgp: e.target.value },
                      }))
                    }
                  />
                  <Button
                    size="sm"
                    loading={mutation.isPending}
                    onClick={() => mutation.mutate({ id: item.id, ...draft })}
                  >
                    {t('actions.save')}
                  </Button>
                </div>
              ) : null}
            </div>
          );
        })}
      </CardBody>
    </Card>
  );
}

function LicenseClassesTab({ query, canEdit, language, onSaved }) {
  const { t } = useTranslation();
  const [drafts, setDrafts] = useState({});

  const mutation = useMutation({
    mutationFn: ({ id, feeEgp, minimumAge, validityYears }) =>
      apiRequest(API_ENDPOINTS.LICENSE_CLASS_BY_ID(id), {
        method: 'PATCH',
        body: {
          feePiasters: Math.round(Number(feeEgp) * 100),
          minimumAge: Number(minimumAge),
          validityYears: Number(validityYears),
        },
      }),
    onSuccess: onSaved,
  });

  if (query.isLoading) return <Skeleton className="h-48 w-full" />;
  const items = query.data?.data || [];

  return (
    <Card>
      <CardBody className="divide-y divide-border-subtle">
        {items.map((item) => {
          const draft = drafts[item.id] ?? {
            feeEgp: String(item.feePiasters / 100),
            minimumAge: String(item.minimumAge),
            validityYears: String(item.validityYears),
          };
          return (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
            >
              <div className="min-w-[240px] flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-fg">{pickLocalized(item.name, language)}</p>
                  {item.isInternationalEligible ? (
                    <span className="rounded-full bg-status-info-bg px-2 py-0.5 text-xs font-medium text-brand">
                      {t('admin:configuration.internationalBadge')}
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 text-xs text-fg-muted">
                  <MoneyDisplay piasters={item.feePiasters} />
                </p>
              </div>
              {canEdit ? (
                <div className="flex flex-wrap items-end gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-fg-muted">
                      {t('admin:configuration.minAge')}
                    </label>
                    <Input
                      type="number"
                      min="16"
                      max="80"
                      dir="ltr"
                      className="w-20 font-mono-code"
                      value={draft.minimumAge}
                      onChange={(e) =>
                        setDrafts((p) => ({
                          ...p,
                          [item.id]: { ...draft, minimumAge: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-fg-muted">
                      {t('admin:configuration.validityYears')}
                    </label>
                    <Input
                      type="number"
                      min="1"
                      max="20"
                      dir="ltr"
                      className="w-20 font-mono-code"
                      value={draft.validityYears}
                      onChange={(e) =>
                        setDrafts((p) => ({
                          ...p,
                          [item.id]: { ...draft, validityYears: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-fg-muted">
                      {t('admin:configuration.feeEgp')}
                    </label>
                    <Input
                      type="number"
                      min="0"
                      dir="ltr"
                      className="w-28 font-mono-code"
                      value={draft.feeEgp}
                      onChange={(e) =>
                        setDrafts((p) => ({
                          ...p,
                          [item.id]: { ...draft, feeEgp: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <Button
                    size="sm"
                    loading={mutation.isPending}
                    onClick={() => mutation.mutate({ id: item.id, ...draft })}
                  >
                    {t('actions.save')}
                  </Button>
                </div>
              ) : null}
            </div>
          );
        })}
      </CardBody>
    </Card>
  );
}

function TestTypesTab({ query, canEdit, language, onSaved }) {
  const { t } = useTranslation();
  const [drafts, setDrafts] = useState({});

  const mutation = useMutation({
    mutationFn: ({ id, feeEgp, passingScore, requiresScore }) =>
      apiRequest(API_ENDPOINTS.TEST_TYPE_BY_ID(id), {
        method: 'PATCH',
        body: {
          feePiasters: Math.round(Number(feeEgp) * 100),
          ...(requiresScore ? { passingScore: Number(passingScore) } : {}),
        },
      }),
    onSuccess: onSaved,
  });

  if (query.isLoading) return <Skeleton className="h-48 w-full" />;
  const items = query.data?.data || [];

  return (
    <Card>
      <CardBody className="divide-y divide-border-subtle">
        {items.map((item) => {
          const draft = drafts[item.id] ?? {
            feeEgp: String(item.feePiasters / 100),
            passingScore: item.passingScore ?? 70,
          };
          return (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
            >
              <div>
                <p className="font-semibold text-fg">{pickLocalized(item.title, language)}</p>
                <p className="mt-0.5 text-xs text-fg-muted">
                  <MoneyDisplay piasters={item.feePiasters} />
                </p>
              </div>
              {canEdit ? (
                <div className="flex flex-wrap items-end gap-2">
                  {item.requiresScore ? (
                    <div>
                      <label className="mb-1 block text-[11px] text-fg-muted">
                        {t('admin:configuration.passingScore')}
                      </label>
                      <Input
                        type="number"
                        min="0"
                        max="100"
                        dir="ltr"
                        className="w-24 font-mono-code"
                        value={draft.passingScore}
                        onChange={(e) =>
                          setDrafts((p) => ({
                            ...p,
                            [item.id]: { ...draft, passingScore: e.target.value },
                          }))
                        }
                      />
                    </div>
                  ) : null}
                  <div>
                    <label className="mb-1 block text-[11px] text-fg-muted">
                      {t('admin:configuration.feeEgp')}
                    </label>
                    <Input
                      type="number"
                      min="0"
                      dir="ltr"
                      className="w-28 font-mono-code"
                      value={draft.feeEgp}
                      onChange={(e) =>
                        setDrafts((p) => ({
                          ...p,
                          [item.id]: { ...draft, feeEgp: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <Button
                    size="sm"
                    loading={mutation.isPending}
                    onClick={() =>
                      mutation.mutate({ id: item.id, requiresScore: item.requiresScore, ...draft })
                    }
                  >
                    {t('actions.save')}
                  </Button>
                </div>
              ) : null}
            </div>
          );
        })}
      </CardBody>
    </Card>
  );
}

function SettingsTab({ query, language, onSaved }) {
  const { t } = useTranslation();
  const [drafts, setDrafts] = useState({});

  const mutation = useMutation({
    mutationFn: ({ key, value }) =>
      apiRequest(API_ENDPOINTS.SETTING_BY_KEY(key), {
        method: 'PATCH',
        body: { value },
      }),
    onSuccess: onSaved,
  });

  if (query.isLoading) return <Skeleton className="h-48 w-full" />;
  const items = query.data?.data || [];

  return (
    <Card>
      <CardBody className="divide-y divide-border-subtle">
        {items.map((setting) => {
          const val = drafts[setting.key] !== undefined ? drafts[setting.key] : setting.value;

          return (
            <div
              key={setting.key}
              className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
            >
              <div className="min-w-[240px] flex-1">
                <p className="text-sm font-semibold text-fg">
                  {t(`admin:configuration.settingNames.${setting.key.replaceAll('.', '_')}`, {
                    defaultValue: pickLocalized(setting.description, language),
                  })}
                </p>
                <p className="mt-0.5 text-xs text-fg-muted">
                  {pickLocalized(setting.description, language)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {Array.isArray(val) ? (
                  <div className="flex flex-wrap gap-2">
                    {['VISION', 'WRITTEN', 'PRACTICAL'].map((code) => (
                      <label
                        key={code}
                        className="flex cursor-pointer items-center gap-1.5 rounded border border-border-subtle px-2.5 py-1 text-xs font-medium text-fg"
                      >
                        <input
                          type="checkbox"
                          checked={val.includes(code)}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...new Set([...val, code])]
                              : val.filter((c) => c !== code);
                            setDrafts((p) => ({ ...p, [setting.key]: next }));
                          }}
                          className="h-3.5 w-3.5 accent-brand"
                        />
                        {t(`services:testNames.${code}`, { defaultValue: code })}
                      </label>
                    ))}
                  </div>
                ) : typeof val === 'boolean' ? (
                  <input
                    type="checkbox"
                    checked={val}
                    onChange={(e) =>
                      setDrafts((p) => ({ ...p, [setting.key]: e.target.checked }))
                    }
                    className="h-5 w-5 accent-brand"
                  />
                ) : (
                  <Input
                    type="number"
                    dir="ltr"
                    className="w-24 font-mono-code"
                    value={String(val)}
                    onChange={(e) =>
                      setDrafts((p) => ({ ...p, [setting.key]: Number(e.target.value) }))
                    }
                  />
                )}
                <Button
                  size="sm"
                  loading={mutation.isPending}
                  onClick={() => mutation.mutate({ key: setting.key, value: val })}
                >
                  {t('actions.save')}
                </Button>
              </div>
            </div>
          );
        })}
      </CardBody>
    </Card>
  );
}
