import { useQuery } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { EmptyState } from '../../components/data-display/EmptyState.jsx';
import { ErrorState } from '../../components/data-display/ErrorState.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody } from '../../components/ui/Card.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { PERMISSIONS } from '../../constants/permissions.js';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { useAuthStore } from '../../stores/auth.store.js';
import { LicensePreviewCard } from './LicensePreviewCard.jsx';

export function LicensesInquiryPage() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canDetain = hasPermission(PERMISSIONS.DETENTIONS_CREATE);
  const driverIdParam = searchParams.get('driverId') || '';

  const [licenseNumber, setLicenseNumber] = useState('');
  const [nationalId, setNationalId] = useState('');

  const queryParams = new URLSearchParams();
  if (licenseNumber.trim()) queryParams.set('licenseNumber', licenseNumber.trim());
  if (nationalId.trim()) queryParams.set('nationalId', nationalId.trim());
  if (driverIdParam) queryParams.set('driverId', driverIdParam);

  const licensesQuery = useQuery({
    queryKey: ['licenses', 'admin', { licenseNumber, nationalId, driverIdParam }],
    queryFn: () => apiRequest(`${API_ENDPOINTS.LICENSES}?${queryParams.toString()}`),
  });

  const licenses = licensesQuery.data?.data || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-fg">{t('admin:licenses.title')}</h1>
        <p className="mt-1 text-sm text-fg-secondary">{t('admin:licenses.subtitle')}</p>
      </div>

      <Card>
        <CardBody className="grid gap-3 sm:grid-cols-2 max-w-2xl">
          <Input
            dir="ltr"
            className="text-start"
            placeholder={t('admin:licenses.searchNumber')}
            value={licenseNumber}
            onChange={(e) => setLicenseNumber(e.target.value.replace(/\D/g, ''))}
          />
          <Input
            dir="ltr"
            className="text-start"
            maxLength={14}
            placeholder={t('admin:licenses.searchNid')}
            value={nationalId}
            onChange={(e) => setNationalId(e.target.value.replace(/\D/g, ''))}
          />
        </CardBody>
      </Card>

      {licensesQuery.isLoading ? (
        <Skeleton className="h-44 w-full" />
      ) : licensesQuery.isError ? (
        <ErrorState error={licensesQuery.error} onRetry={licensesQuery.refetch} />
      ) : licenses.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="space-y-4">
          {licenses.map((lic) => (
            <LicensePreviewCard
              key={lic.id}
              license={lic}
              footer={
                canDetain && lic.isActive && !lic.isDetained ? (
                  <Link to={`/admin/detentions?licenseNumber=${lic.licenseNumber}`}>
                    <Button size="sm" variant="destructive">
                      <Lock className="h-3.5 w-3.5" />
                      {t('admin:detentions.detainBtn')}
                    </Button>
                  </Link>
                ) : null
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
