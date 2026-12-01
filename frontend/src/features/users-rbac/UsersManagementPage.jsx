import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Plus, Search, Shield, UserCheck, UserX } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { EmptyState } from '../../components/data-display/EmptyState.jsx';
import { ErrorState } from '../../components/data-display/ErrorState.jsx';
import { StatusBadge } from '../../components/data-display/StatusBadge.jsx';
import { EgyptianPhoneInput } from '../../components/forms/EgyptianPhoneInput.jsx';
import { NationalIdInput } from '../../components/forms/NationalIdInput.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody } from '../../components/ui/Card.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { EGYPTIAN_GOVERNORATES } from '../../constants/governorates.js';
import { PERMISSIONS } from '../../constants/permissions.js';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { pickLocalized } from '../../lib/formatters/localizedField.js';
import { parseEgyptianNationalId } from '../../lib/validators/egyptianNationalId.js';
import { normalizeEgyptianMobile } from '../../lib/validators/egyptianPhone.js';
import { useAuthStore } from '../../stores/auth.store.js';

export function UsersManagementPage() {
  const { t } = useTranslation();
  const { language } = useLocale();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canManage = hasPermission(PERMISSIONS.USERS_MANAGE);

  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [editRolesUser, setEditRolesUser] = useState(null);
  const [resetPwUser, setResetPwUser] = useState(null);

  const usersQuery = useQuery({
    queryKey: ['users', { q: search }],
    queryFn: () =>
      apiRequest(
        `${API_ENDPOINTS.USERS}?accountType=staff${
          search ? `&q=${encodeURIComponent(search)}` : ''
        }`
      ),
  });

  const rolesQuery = useQuery({
    queryKey: ['roles'],
    queryFn: () => apiRequest(API_ENDPOINTS.ROLES),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, activate }) =>
      apiRequest(activate ? API_ENDPOINTS.USER_ACTIVATE(id) : API_ENDPOINTS.USER_DEACTIVATE(id), {
        method: 'POST',
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
  });

  const users = usersQuery.data?.data || [];
  const roles = rolesQuery.data?.data || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-fg">{t('admin:users.title')}</h1>
          <p className="mt-1 text-sm text-fg-secondary">{t('admin:users.subtitle')}</p>
        </div>
        {canManage ? (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            {t('admin:users.createButton')}
          </Button>
        ) : null}
      </div>

      <Card>
        <CardBody className="space-y-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute start-3 top-3 h-4 w-4 text-fg-muted" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('admin:users.searchPlaceholder')}
              className="ps-9"
            />
          </div>

          {toggleActiveMutation.isError ? (
            <Alert tone="danger">{t(`errors:${toggleActiveMutation.error.code}`)}</Alert>
          ) : null}

          {usersQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : usersQuery.isError ? (
            <ErrorState error={usersQuery.error} onRetry={usersQuery.refetch} />
          ) : users.length === 0 ? (
            <EmptyState />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-start text-sm">
                <thead>
                  <tr className="border-b border-border-subtle bg-surface-subtle text-xs font-semibold text-fg-secondary">
                    <th className="px-4 py-3 text-start">{t('admin:users.columns.username')}</th>
                    <th className="px-4 py-3 text-start">{t('admin:users.columns.fullName')}</th>
                    <th className="px-4 py-3 text-start">{t('admin:users.columns.nationalId')}</th>
                    <th className="px-4 py-3 text-start">{t('admin:users.columns.roles')}</th>
                    <th className="px-4 py-3 text-start">{t('admin:users.columns.status')}</th>
                    {canManage ? (
                      <th className="px-4 py-3 text-end">{t('admin:users.columns.actions')}</th>
                    ) : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-surface-subtle/60">
                      <td dir="ltr" className="px-4 py-3 text-start font-mono-code font-medium">
                        {u.username}
                      </td>
                      <td className="px-4 py-3">{u.person?.fullName || '—'}</td>
                      <td dir="ltr" className="px-4 py-3 text-start font-mono-code text-fg-muted">
                        {u.person?.nationalId}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {(u.roles || []).map((r) => (
                            <span
                              key={r.id}
                              className="rounded bg-surface-subtle px-2 py-0.5 text-xs font-medium text-fg-secondary"
                            >
                              {pickLocalized(r.name, language) || r.code}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          status={u.isActive ? 'active' : 'inactive'}
                          label={t(`status.${u.isActive ? 'active' : 'inactive'}`)}
                        />
                      </td>
                      {canManage ? (
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setEditRolesUser(u)}
                              title={t('admin:users.actions.editRoles')}
                            >
                              <Shield className="h-4 w-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setResetPwUser(u)}
                              title={t('admin:users.actions.resetPassword')}
                            >
                              <KeyRound className="h-4 w-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                toggleActiveMutation.mutate({
                                  id: u.id,
                                  activate: !u.isActive,
                                })
                              }
                              title={
                                u.isActive
                                  ? t('admin:users.actions.freeze')
                                  : t('admin:users.actions.activate')
                              }
                            >
                              {u.isActive ? (
                                <UserX className="h-4 w-4 text-status-danger-fg" />
                              ) : (
                                <UserCheck className="h-4 w-4 text-status-success-fg" />
                              )}
                            </Button>
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {createOpen ? (
        <CreateStaffUserModal
          open={createOpen}
          onOpenChange={setCreateOpen}
          roles={roles}
          language={language}
          onCreated={() => {
            queryClient.invalidateQueries({ queryKey: ['users'] });
            setCreateOpen(false);
          }}
        />
      ) : null}

      {editRolesUser ? (
        <EditUserRolesModal
          user={editRolesUser}
          roles={roles}
          language={language}
          onClose={() => setEditRolesUser(null)}
          onSaved={() => {
            queryClient.invalidateQueries({ queryKey: ['users'] });
            setEditRolesUser(null);
          }}
        />
      ) : null}

      {resetPwUser ? (
        <ResetPasswordModal
          user={resetPwUser}
          onClose={() => setResetPwUser(null)}
          onSaved={() => setResetPwUser(null)}
        />
      ) : null}
    </div>
  );
}

function CreateStaffUserModal({ open, onOpenChange, roles, language, onCreated }) {
  const { t } = useTranslation();
  const [nid, setNid] = useState('');
  const [matchedPerson, setMatchedPerson] = useState(null);
  const [lookupNotFound, setLookupNotFound] = useState(false);
  const [lookupError, setLookupError] = useState(null);

  // Inline new person fields (shown only if National ID does not exist yet)
  const [firstName, setFirstName] = useState('');
  const [secondName, setSecondName] = useState('');
  const [thirdName, setThirdName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [addressLine, setAddressLine] = useState('');

  // Staff account fields
  const [username, setUsername] = useState('');
  const [temporaryPassword, setTemporaryPassword] = useState('');
  const [selectedRoles, setSelectedRoles] = useState([]);
  const [submitError, setSubmitError] = useState(null);

  const lookupMutation = useMutation({
    mutationFn: (nationalId) =>
      apiRequest(`${API_ENDPOINTS.PEOPLE_LOOKUP}?nationalId=${encodeURIComponent(nationalId)}`),
    onSuccess: (res) => {
      setMatchedPerson(res.data);
      setLookupNotFound(false);
      setLookupError(null);
    },
    onError: (err) => {
      setMatchedPerson(null);
      if (err.status === 404) {
        setLookupNotFound(true);
        setLookupError(null);
      } else {
        setLookupNotFound(false);
        setLookupError(err.code);
      }
    },
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      setSubmitError(null);
      let personId = matchedPerson?.id;

      if (!personId) {
        const parsedNid = parseEgyptianNationalId(nid);
        if (!parsedNid.valid) {
          throw { code: 'NATIONAL_ID_INVALID' };
        }
        const parsedPhone = normalizeEgyptianMobile(phone);
        if (!parsedPhone.valid) {
          throw { code: 'PHONE_INVALID' };
        }

        const createdPerson = await apiRequest(API_ENDPOINTS.PEOPLE, {
          method: 'POST',
          body: {
            nationalId: parsedNid.normalized,
            name: { first: firstName, second: secondName, third: thirdName, last: lastName },
            dateOfBirth: parsedNid.dateOfBirth,
            gender: parsedNid.gender,
            address: {
              governorateCode: parsedNid.governorateCode,
              city,
              line: addressLine,
            },
            phone: parsedPhone.e164,
          },
        });
        personId = createdPerson.data.id;
      }

      return apiRequest(API_ENDPOINTS.USERS, {
        method: 'POST',
        body: {
          personId,
          username,
          temporaryPassword,
          roleIds: selectedRoles,
        },
      });
    },
    onSuccess: onCreated,
    onError: (err) => setSubmitError(err?.code || 'INTERNAL_ERROR'),
  });

  const toggleRole = (roleId) => {
    setSelectedRoles((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId]
    );
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t('admin:users.createModal.title')}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-5">
        {submitError ? <Alert tone="danger">{t(`errors:${submitError}`)}</Alert> : null}

        {/* Step 1: Lookup Person by National ID */}
        <div className="space-y-2">
          <label className="block text-sm font-semibold text-fg">
            {t('admin:users.createModal.lookupStep')}
          </label>
          <div className="flex gap-2">
            <NationalIdInput
              value={nid}
              onChange={(e) => setNid(e.target.value)}
              placeholder={t('admin:users.createModal.lookupNidPlaceholder')}
            />
            <Button
              type="button"
              variant="secondary"
              loading={lookupMutation.isPending}
              onClick={() => lookupMutation.mutate(nid)}
            >
              {t('admin:users.createModal.lookupButton')}
            </Button>
          </div>
          {lookupError ? <Alert tone="danger">{t(`errors:${lookupError}`)}</Alert> : null}
          {matchedPerson ? (
            <Alert tone="success">
              {t('admin:users.createModal.personFound')}{' '}
              <strong>{matchedPerson.fullName}</strong> (#{matchedPerson.personNumber})
            </Alert>
          ) : null}
          {lookupNotFound ? (
            <Alert tone="warning">{t('admin:users.createModal.personNotFound')}</Alert>
          ) : null}
        </div>

        {/* Optional Inline New Person Creation */}
        {lookupNotFound && !matchedPerson ? (
          <div className="space-y-3 rounded-lg border border-border-subtle bg-surface-subtle p-4">
            <p className="text-sm font-semibold text-fg">
              {t('admin:users.createModal.createPersonToggle')}
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                placeholder={t('auth:citizenRegister.firstName')}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
              <Input
                placeholder={t('auth:citizenRegister.secondName')}
                value={secondName}
                onChange={(e) => setSecondName(e.target.value)}
              />
              <Input
                placeholder={t('auth:citizenRegister.thirdName')}
                value={thirdName}
                onChange={(e) => setThirdName(e.target.value)}
              />
              <Input
                placeholder={t('auth:citizenRegister.lastName')}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
              />
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <EgyptianPhoneInput
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01012345678"
              />
              <Input
                placeholder={t('auth:citizenRegister.city')}
                value={city}
                onChange={(e) => setCity(e.target.value)}
              />
            </div>
            <Input
              placeholder={t('auth:citizenRegister.addressLine')}
              value={addressLine}
              onChange={(e) => setAddressLine(e.target.value)}
            />
            {parseEgyptianNationalId(nid).valid ? (
              <p className="text-xs text-fg-muted">
                {EGYPTIAN_GOVERNORATES[parseEgyptianNationalId(nid).governorateCode]?.[language]} —{' '}
                {parseEgyptianNationalId(nid).dateOfBirth}
              </p>
            ) : null}
          </div>
        ) : null}

        {/* Account Details */}
        {matchedPerson || lookupNotFound ? (
          <div className="space-y-4 border-t border-border-subtle pt-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-fg-secondary">
                  {t('admin:users.createModal.username')}
                </label>
                <Input
                  dir="ltr"
                  className="text-start"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-fg-secondary">
                  {t('admin:users.createModal.tempPassword')}
                </label>
                <Input
                  type="password"
                  value={temporaryPassword}
                  onChange={(e) => setTemporaryPassword(e.target.value)}
                />
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold text-fg-secondary">
                {t('admin:users.createModal.assignRoles')}
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {roles.map((r) => (
                  <label
                    key={r.id}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-sm hover:bg-surface-subtle"
                  >
                    <input
                      type="checkbox"
                      checked={selectedRoles.includes(r.id)}
                      onChange={() => toggleRole(r.id)}
                      className="h-4 w-4 accent-brand"
                    />
                    <span>{pickLocalized(r.name, language)}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => onOpenChange(false)}>
                {t('actions.cancel')}
              </Button>
              <Button
                loading={createMutation.isPending}
                disabled={selectedRoles.length === 0 || !username || temporaryPassword.length < 12}
                onClick={() => createMutation.mutate()}
              >
                {t('admin:users.createModal.submit')}
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

function EditUserRolesModal({ user, roles, language, onClose, onSaved }) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState(() => (user.roles || []).map((r) => r.id));

  const mutation = useMutation({
    mutationFn: () =>
      apiRequest(API_ENDPOINTS.USER_BY_ID(user.id), {
        method: 'PATCH',
        body: { roleIds: selected },
      }),
    onSuccess: onSaved,
  });

  const toggle = (id) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <Modal
      open
      onOpenChange={onClose}
      title={t('admin:users.editRolesModal.title', { username: user.username })}
    >
      <div className="space-y-4">
        {mutation.isError ? <Alert tone="danger">{t(`errors:${mutation.error.code}`)}</Alert> : null}
        <div className="grid gap-2">
          {roles.map((r) => (
            <label
              key={r.id}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border-subtle px-3 py-2 text-sm"
            >
              <input
                type="checkbox"
                checked={selected.includes(r.id)}
                onChange={() => toggle(r.id)}
                className="h-4 w-4 accent-brand"
              />
              <span>{pickLocalized(r.name, language)}</span>
            </label>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button
            loading={mutation.isPending}
            disabled={selected.length === 0}
            onClick={() => mutation.mutate()}
          >
            {t('admin:users.editRolesModal.submit')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function ResetPasswordModal({ user, onClose, onSaved }) {
  const { t } = useTranslation();
  const [tempPassword, setTempPassword] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      apiRequest(API_ENDPOINTS.USER_RESET_PASSWORD(user.id), {
        method: 'POST',
        body: { temporaryPassword: tempPassword },
      }),
    onSuccess: onSaved,
  });

  return (
    <Modal open onOpenChange={onClose} title={t('admin:users.resetModal.title')}>
      <div className="space-y-4">
        {mutation.isError ? <Alert tone="danger">{t(`errors:${mutation.error.code}`)}</Alert> : null}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-fg-secondary">
            {t('admin:users.resetModal.tempPassword')}
          </label>
          <Input
            type="password"
            value={tempPassword}
            onChange={(e) => setTempPassword(e.target.value)}
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button
            loading={mutation.isPending}
            disabled={tempPassword.length < 12}
            onClick={() => mutation.mutate()}
          >
            {t('admin:users.resetModal.submit')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
