import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  Check,
  Edit3,
  FileText,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { DocumentActions } from '../../components/data-display/DocumentActions.jsx';
import { ErrorState } from '../../components/data-display/ErrorState.jsx';
import { ProtectedImage } from '../../components/data-display/ProtectedImage.jsx';
import { StatusBadge } from '../../components/data-display/StatusBadge.jsx';
import { FileDropzone } from '../../components/forms/FileDropzone.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '../../components/ui/Card.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { EGYPTIAN_GOVERNORATES } from '../../constants/governorates.js';
import { PERMISSIONS } from '../../constants/permissions.js';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { formatCairoDateTime } from '../../lib/formatters/dates.js';
import { pickLocalized } from '../../lib/formatters/localizedField.js';
import { useAuthStore } from '../../stores/auth.store.js';

export function PersonDetailsPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const { language } = useLocale();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);

  const canUpdate = hasPermission(PERMISSIONS.PEOPLE_UPDATE);
  const canUpdateIdentity = hasPermission(PERMISSIONS.PEOPLE_UPDATE_IDENTITY);
  const canReviewDocs = hasPermission(PERMISSIONS.DOCUMENTS_REVIEW);
  const canArchive = hasPermission(PERMISSIONS.PEOPLE_ARCHIVE);

  const [rejectingDocId, setRejectingDocId] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [editContactOpen, setEditContactOpen] = useState(false);

  const personQuery = useQuery({
    queryKey: ['people', 'detail', id],
    queryFn: () => apiRequest(API_ENDPOINTS.PERSON_BY_ID(id)),
  });

  const verifyIdentityMutation = useMutation({
    mutationFn: () =>
      apiRequest(API_ENDPOINTS.PERSON_VERIFY_IDENTITY(id), {
        method: 'POST',
        body: { notes: 'Verified at counter' },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['people', 'detail', id] }),
  });

  const photoMutation = useMutation({
    mutationFn: (file) => {
      const fd = new FormData();
      fd.append('file', file);
      return apiRequest(API_ENDPOINTS.PERSON_PHOTO(id), { method: 'PUT', body: fd });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['people', 'detail', id] }),
  });

  const acceptDocMutation = useMutation({
    mutationFn: (docId) =>
      apiRequest(API_ENDPOINTS.DOCUMENT_ACCEPT(docId), { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['people', 'detail', id] }),
  });

  const rejectDocMutation = useMutation({
    mutationFn: ({ docId, reason }) =>
      apiRequest(API_ENDPOINTS.DOCUMENT_REJECT(docId), {
        method: 'POST',
        body: { reason },
      }),
    onSuccess: () => {
      setRejectingDocId(null);
      setRejectReason('');
      queryClient.invalidateQueries({ queryKey: ['people', 'detail', id] });
    },
  });

  const archiveMutation = useMutation({
    mutationFn: () => apiRequest(API_ENDPOINTS.PERSON_BY_ID(id), { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['people'] });
      navigate('/admin/people', { replace: true });
    },
  });

  if (personQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (personQuery.isError) {
    return <ErrorState error={personQuery.error} onRetry={personQuery.refetch} />;
  }

  const person = personQuery.data.data;
  const citizenAccount = person.accounts?.citizen;
  const staffAccount = person.accounts?.staff;
  const verificationStatus = citizenAccount?.identityVerification?.status || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-fg">
            {t('admin:people.detailsTitle', { number: person.personNumber })}
          </h1>
          <p className="mt-1 text-sm text-fg-secondary">{person.fullName}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canUpdate ? (
            <Button variant="secondary" size="sm" onClick={() => setEditContactOpen(true)}>
              <Edit3 className="h-4 w-4" />
              {t('admin:people.editContact')}
            </Button>
          ) : null}
          {canUpdateIdentity && citizenAccount && verificationStatus !== 'verified' ? (
            <Button
              size="sm"
              loading={verifyIdentityMutation.isPending}
              onClick={() => verifyIdentityMutation.mutate()}
            >
              <ShieldCheck className="h-4 w-4" />
              {t('admin:people.verifyIdentity')}
            </Button>
          ) : null}
          {canArchive ? (
            <Button
              variant="destructive"
              size="sm"
              loading={archiveMutation.isPending}
              onClick={() => archiveMutation.mutate()}
            >
              <Archive className="h-4 w-4" />
              {t('admin:people.archivePerson')}
            </Button>
          ) : null}
        </div>
      </div>

      {verifyIdentityMutation.isError ? (
        <Alert tone="danger">{t(`errors:${verifyIdentityMutation.error.code}`)}</Alert>
      ) : null}
      {archiveMutation.isError ? (
        <Alert tone="danger">{t(`errors:${archiveMutation.error.code}`)}</Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title={t('portal:profile.civilCardTitle')}
            action={
              verificationStatus ? (
                <StatusBadge
                  status={verificationStatus}
                  label={t(`status.${verificationStatus}`)}
                />
              ) : null
            }
          />
          <CardBody>
            <dl className="grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-fg-muted">{t('admin:people.columns.nationalId')}</dt>
                <dd dir="ltr" className="mt-1 text-sm font-semibold text-start font-mono-code">
                  {person.nationalId}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-fg-muted">{t('admin:people.columns.phone')}</dt>
                <dd dir="ltr" className="mt-1 text-sm font-semibold text-start font-mono-code">
                  {person.phone}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-fg-muted">{t('portal:profile.dateOfBirth')}</dt>
                <dd dir="ltr" className="mt-1 text-sm font-semibold text-start font-mono-code">
                  {person.dateOfBirth}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-fg-muted">{t('portal:profile.gender')}</dt>
                <dd className="mt-1 text-sm font-semibold">{t(`gender.${person.gender}`)}</dd>
              </div>
              <div>
                <dt className="text-xs text-fg-muted">{t('portal:profile.nationality')}</dt>
                <dd className="mt-1 text-sm font-semibold">
                  {pickLocalized(person.nationality?.name, language)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-fg-muted">{t('admin:people.columns.governorate')}</dt>
                <dd className="mt-1 text-sm font-semibold">
                  {EGYPTIAN_GOVERNORATES[person.address?.governorateCode]?.[language]} —{' '}
                  {person.address?.city}
                </dd>
              </div>
            </dl>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={t('portal:profile.photoTitle')} />
          <CardBody className="flex flex-col items-center gap-4">
            <ProtectedImage
              fileId={person.photoFileId}
              alt={person.fullName}
              className="h-32 w-32 rounded-xl border border-border-subtle"
            />
            {canUpdate ? (
              <div className="w-full">
                <FileDropzone
                  accept="image/jpeg,image/png,image/webp"
                  hint={t('documents.photoHint')}
                  disabled={photoMutation.isPending}
                  onFileSelected={(file) => photoMutation.mutate(file)}
                />
              </div>
            ) : null}
          </CardBody>
        </Card>
      </div>

      {/* Linked Accounts */}
      <Card>
        <CardHeader title={t('admin:people.linkedAccounts')} />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-border-subtle p-4">
            <p className="text-xs font-semibold text-fg-muted">
              {t('admin:people.citizenAccount')}
            </p>
            <p className="mt-1 text-sm font-medium">
              {citizenAccount ? citizenAccount.email : t('admin:people.noAccount')}
            </p>
          </div>
          <div className="rounded-lg border border-border-subtle p-4">
            <p className="text-xs font-semibold text-fg-muted">{t('admin:people.staffAccount')}</p>
            <p dir="ltr" className="mt-1 text-sm font-medium text-start font-mono-code">
              {staffAccount ? staffAccount.username : t('admin:people.noAccount')}
            </p>
          </div>
        </CardBody>
      </Card>

      {/* Documents Review */}
      <Card>
        <CardHeader title={t('admin:people.documentsTitle')} />
        <CardBody>
          <div className="divide-y divide-border-subtle">
            {(person.documents || []).map((doc) => (
              <div key={doc.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex items-center gap-3">
                  <FileText className="h-5 w-5 text-brand" />
                  <div>
                    <p className="text-sm font-medium">{t(`documents.types.${doc.type}`)}</p>
                    <p className="text-xs text-fg-muted">
                      {doc.file?.originalName} · {formatCairoDateTime(doc.createdAt, language)}
                    </p>
                    {doc.rejectionReason ? (
                      <p className="mt-0.5 text-xs text-status-danger-fg">{doc.rejectionReason}</p>
                    ) : null}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={doc.status} label={t(`status.${doc.status}`)} />
                  <DocumentActions file={doc.file} title={t(`documents.types.${doc.type}`)} />
                  {canReviewDocs && doc.status !== 'accepted' ? (
                    <Button
                      size="sm"
                      onClick={() => acceptDocMutation.mutate(doc.id)}
                      loading={acceptDocMutation.isPending}
                    >
                      <Check className="h-3.5 w-3.5" />
                      {t('admin:people.acceptDoc')}
                    </Button>
                  ) : null}
                  {canReviewDocs && doc.status !== 'rejected' ? (
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => setRejectingDocId(doc.id)}
                    >
                      <X className="h-3.5 w-3.5" />
                      {t('admin:people.rejectDoc')}
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </CardBody>
      </Card>

      {rejectingDocId ? (
        <Modal
          open
          onOpenChange={() => setRejectingDocId(null)}
          title={t('admin:people.rejectDoc')}
        >
          <div className="space-y-4">
            <Input
              placeholder={t('admin:people.rejectReasonPrompt')}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setRejectingDocId(null)}>
                {t('actions.cancel')}
              </Button>
              <Button
                variant="destructive"
                disabled={rejectReason.trim().length < 3}
                loading={rejectDocMutation.isPending}
                onClick={() =>
                  rejectDocMutation.mutate({ docId: rejectingDocId, reason: rejectReason })
                }
              >
                {t('admin:people.rejectDoc')}
              </Button>
            </div>
          </div>
        </Modal>
      ) : null}

      {editContactOpen ? (
        <EditContactModal
          person={person}
          onClose={() => setEditContactOpen(false)}
          onSaved={() => {
            queryClient.invalidateQueries({ queryKey: ['people', 'detail', id] });
            setEditContactOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}

function EditContactModal({ person, onClose, onSaved }) {
  const { t } = useTranslation();
  const [phone, setPhone] = useState(person.phone || '');
  const [city, setCity] = useState(person.address?.city || '');
  const [line, setLine] = useState(person.address?.line || '');

  const mutation = useMutation({
    mutationFn: () =>
      apiRequest(API_ENDPOINTS.PERSON_BY_ID(person.id), {
        method: 'PATCH',
        body: {
          phone,
          address: {
            governorateCode: person.address.governorateCode,
            city,
            line,
          },
        },
      }),
    onSuccess: onSaved,
  });

  return (
    <Modal open onOpenChange={onClose} title={t('admin:people.editContact')}>
      <div className="space-y-4">
        {mutation.isError ? <Alert tone="danger">{t(`errors:${mutation.error.code}`)}</Alert> : null}
        <div>
          <label className="mb-1 block text-xs font-medium">{t('admin:people.columns.phone')}</label>
          <Input dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">{t('auth:citizenRegister.city')}</label>
          <Input value={city} onChange={(e) => setCity(e.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">
            {t('auth:citizenRegister.addressLine')}
          </label>
          <Input value={line} onChange={(e) => setLine(e.target.value)} />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button loading={mutation.isPending} onClick={() => mutation.mutate()}>
            {t('actions.save')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
