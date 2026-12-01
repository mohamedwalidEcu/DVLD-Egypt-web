import { lazy, Suspense } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { PublicLayout } from '../layouts/PublicLayout/PublicLayout.jsx';
import { CitizenLayout } from '../layouts/CitizenLayout/CitizenLayout.jsx';
import { AdminLayout } from '../layouts/AdminLayout/AdminLayout.jsx';
import { PERMISSIONS } from '../constants/permissions.js';
import { GuestOnly } from './guards/GuestOnly.jsx';
import { RequireCitizen } from './guards/RequireCitizen.jsx';
import { RequirePermission } from './guards/RequirePermission.jsx';
import { RequireStaff } from './guards/RequireStaff.jsx';

const HomePage = lazy(() =>
  import('../features/public/HomePage.jsx').then((m) => ({ default: m.HomePage }))
);
const CitizenLoginPage = lazy(() =>
  import('../features/auth/CitizenLoginPage.jsx').then((m) => ({ default: m.CitizenLoginPage }))
);
const CitizenRegisterPage = lazy(() =>
  import('../features/auth/CitizenRegisterPage.jsx').then((m) => ({
    default: m.CitizenRegisterPage,
  }))
);
const ForgotPasswordPage = lazy(() =>
  import('../features/auth/ForgotPasswordPage.jsx').then((m) => ({
    default: m.ForgotPasswordPage,
  }))
);
const ResetPasswordPage = lazy(() =>
  import('../features/auth/ResetPasswordPage.jsx').then((m) => ({
    default: m.ResetPasswordPage,
  }))
);
const StaffLoginPage = lazy(() =>
  import('../features/auth/StaffLoginPage.jsx').then((m) => ({ default: m.StaffLoginPage }))
);
const CitizenOverviewPage = lazy(() =>
  import('../features/citizen-overview/CitizenOverviewPage.jsx').then((m) => ({
    default: m.CitizenOverviewPage,
  }))
);
const CitizenProfilePage = lazy(() =>
  import('../features/people/CitizenProfilePage.jsx').then((m) => ({
    default: m.CitizenProfilePage,
  }))
);
const AdminDashboardPage = lazy(() =>
  import('../features/admin-dashboard/AdminDashboardPage.jsx').then((m) => ({
    default: m.AdminDashboardPage,
  }))
);
const PeopleManagementPage = lazy(() =>
  import('../features/people/PeopleManagementPage.jsx').then((m) => ({
    default: m.PeopleManagementPage,
  }))
);
const PersonDetailsPage = lazy(() =>
  import('../features/people/PersonDetailsPage.jsx').then((m) => ({
    default: m.PersonDetailsPage,
  }))
);
const ConfigurationPage = lazy(() =>
  import('../features/configuration/ConfigurationPage.jsx').then((m) => ({
    default: m.ConfigurationPage,
  }))
);
const UsersManagementPage = lazy(() =>
  import('../features/users-rbac/UsersManagementPage.jsx').then((m) => ({
    default: m.UsersManagementPage,
  }))
);
const RolesManagementPage = lazy(() =>
  import('../features/users-rbac/RolesManagementPage.jsx').then((m) => ({
    default: m.RolesManagementPage,
  }))
);
const ServicesCatalogPage = lazy(() =>
  import('../features/applications/ServicesCatalogPage.jsx').then((m) => ({
    default: m.ServicesCatalogPage,
  }))
);
const ApplyServiceWizardPage = lazy(() =>
  import('../features/applications/ApplyServiceWizardPage.jsx').then((m) => ({
    default: m.ApplyServiceWizardPage,
  }))
);
const MyApplicationsPage = lazy(() =>
  import('../features/applications/MyApplicationsPage.jsx').then((m) => ({
    default: m.MyApplicationsPage,
  }))
);
const ApplicationDetailsPage = lazy(() =>
  import('../features/applications/ApplicationDetailsPage.jsx').then((m) => ({
    default: m.ApplicationDetailsPage,
  }))
);
const PaymentsPage = lazy(() =>
  import('../features/payments/PaymentsPage.jsx').then((m) => ({
    default: m.PaymentsPage,
  }))
);
const PaymentCheckoutPage = lazy(() =>
  import('../features/payments/PaymentCheckoutPage.jsx').then((m) => ({
    default: m.PaymentCheckoutPage,
  }))
);
const ApplicationsManagementPage = lazy(() =>
  import('../features/applications/ApplicationsManagementPage.jsx').then((m) => ({
    default: m.ApplicationsManagementPage,
  }))
);
const CounterIntakePage = lazy(() =>
  import('../features/applications/CounterIntakePage.jsx').then((m) => ({
    default: m.CounterIntakePage,
  }))
);
const ApplicationReviewPage = lazy(() =>
  import('../features/applications/ApplicationReviewPage.jsx').then((m) => ({
    default: m.ApplicationReviewPage,
  }))
);
const MyAppointmentsPage = lazy(() =>
  import('../features/testing/MyAppointmentsPage.jsx').then((m) => ({
    default: m.MyAppointmentsPage,
  }))
);
const MyLicensesPage = lazy(() =>
  import('../features/licensing/MyLicensesPage.jsx').then((m) => ({
    default: m.MyLicensesPage,
  }))
);
const NotificationsPage = lazy(() =>
  import('../features/notifications/NotificationsPage.jsx').then((m) => ({
    default: m.NotificationsPage,
  }))
);
const TestSlotsPage = lazy(() =>
  import('../features/testing/TestSlotsPage.jsx').then((m) => ({
    default: m.TestSlotsPage,
  }))
);
const ExaminerQueuePage = lazy(() =>
  import('../features/testing/ExaminerQueuePage.jsx').then((m) => ({
    default: m.ExaminerQueuePage,
  }))
);
const LicensesInquiryPage = lazy(() =>
  import('../features/licensing/LicensesInquiryPage.jsx').then((m) => ({
    default: m.LicensesInquiryPage,
  }))
);
const DriversRegistryPage = lazy(() =>
  import('../features/licensing/DriversRegistryPage.jsx').then((m) => ({
    default: m.DriversRegistryPage,
  }))
);
const DetentionsManagementPage = lazy(() =>
  import('../features/licensing/DetentionsManagementPage.jsx').then((m) => ({
    default: m.DetentionsManagementPage,
  }))
);
const InternationalLicensesPage = lazy(() =>
  import('../features/licensing/InternationalLicensesPage.jsx').then((m) => ({
    default: m.InternationalLicensesPage,
  }))
);
const NewsListPage = lazy(() =>
  import('../features/public/NewsListPage.jsx').then((m) => ({
    default: m.NewsListPage,
  }))
);
const NewsArticlePage = lazy(() =>
  import('../features/public/NewsArticlePage.jsx').then((m) => ({
    default: m.NewsArticlePage,
  }))
);
const NewsManagementPage = lazy(() =>
  import('../features/news/NewsManagementPage.jsx').then((m) => ({
    default: m.NewsManagementPage,
  }))
);
const AuditLogsPage = lazy(() =>
  import('../features/audit-logs/AuditLogsPage.jsx').then((m) => ({
    default: m.AuditLogsPage,
  }))
);

function LazyPage({ children }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center">
          <div className="h-7 w-7 animate-spin rounded-full border-4 border-border-strong border-t-brand" />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <PublicLayout />,
    children: [
      {
        index: true,
        element: (
          <LazyPage>
            <HomePage />
          </LazyPage>
        ),
      },
      {
        path: 'news',
        element: (
          <LazyPage>
            <NewsListPage />
          </LazyPage>
        ),
      },
      {
        path: 'news/:slug',
        element: (
          <LazyPage>
            <NewsArticlePage />
          </LazyPage>
        ),
      },
      {
        element: <GuestOnly />,
        children: [
          {
            path: 'login',
            element: (
              <LazyPage>
                <CitizenLoginPage />
              </LazyPage>
            ),
          },
          {
            path: 'register',
            element: (
              <LazyPage>
                <CitizenRegisterPage />
              </LazyPage>
            ),
          },
          {
            path: 'forgot-password',
            element: (
              <LazyPage>
                <ForgotPasswordPage />
              </LazyPage>
            ),
          },
          {
            path: 'reset-password',
            element: (
              <LazyPage>
                <ResetPasswordPage />
              </LazyPage>
            ),
          },
        ],
      },
    ],
  },
  {
    path: '/portal',
    element: <RequireCitizen />,
    children: [
      {
        element: <CitizenLayout />,
        children: [
          {
            index: true,
            element: (
              <LazyPage>
                <CitizenOverviewPage />
              </LazyPage>
            ),
          },
          {
            path: 'profile',
            element: (
              <LazyPage>
                <CitizenProfilePage />
              </LazyPage>
            ),
          },
          {
            path: 'services',
            element: (
              <LazyPage>
                <ServicesCatalogPage />
              </LazyPage>
            ),
          },
          {
            path: 'apply/:serviceCode',
            element: (
              <LazyPage>
                <ApplyServiceWizardPage />
              </LazyPage>
            ),
          },
          {
            path: 'applications',
            element: (
              <LazyPage>
                <MyApplicationsPage />
              </LazyPage>
            ),
          },
          {
            path: 'applications/:id',
            element: (
              <LazyPage>
                <ApplicationDetailsPage />
              </LazyPage>
            ),
          },
          {
            path: 'payments',
            element: (
              <LazyPage>
                <PaymentsPage />
              </LazyPage>
            ),
          },
          {
            path: 'payments/:id/checkout',
            element: (
              <LazyPage>
                <PaymentCheckoutPage />
              </LazyPage>
            ),
          },
          {
            path: 'appointments',
            element: (
              <LazyPage>
                <MyAppointmentsPage />
              </LazyPage>
            ),
          },
          {
            path: 'licenses',
            element: (
              <LazyPage>
                <MyLicensesPage />
              </LazyPage>
            ),
          },
          {
            path: 'notifications',
            element: (
              <LazyPage>
                <NotificationsPage />
              </LazyPage>
            ),
          },
        ],
      },
    ],
  },
  {
    path: '/admin/login',
    element: (
      <LazyPage>
        <StaffLoginPage />
      </LazyPage>
    ),
  },
  {
    path: '/admin',
    element: <RequireStaff />,
    children: [
      {
        element: <AdminLayout />,
        children: [
          {
            index: true,
            element: (
              <LazyPage>
                <AdminDashboardPage />
              </LazyPage>
            ),
          },
          {
            element: <RequirePermission anyOf={[PERMISSIONS.APPLICATIONS_CREATE]} />,
            children: [
              {
                path: 'applications/new',
                element: (
                  <LazyPage>
                    <CounterIntakePage />
                  </LazyPage>
                ),
              },
            ],
          },
          {
            element: <RequirePermission anyOf={[PERMISSIONS.APPLICATIONS_VIEW]} />,
            children: [
              {
                path: 'applications',
                element: (
                  <LazyPage>
                    <ApplicationsManagementPage />
                  </LazyPage>
                ),
              },
              {
                path: 'applications/:id',
                element: (
                  <LazyPage>
                    <ApplicationReviewPage />
                  </LazyPage>
                ),
              },
            ],
          },
          {
            element: (
              <RequirePermission anyOf={[PERMISSIONS.SLOTS_MANAGE, PERMISSIONS.APPOINTMENTS_MANAGE]} />
            ),
            children: [
              {
                path: 'test-slots',
                element: (
                  <LazyPage>
                    <TestSlotsPage />
                  </LazyPage>
                ),
              },
            ],
          },
          {
            element: (
              <RequirePermission anyOf={[PERMISSIONS.TESTS_RECORD, PERMISSIONS.APPOINTMENTS_VIEW]} />
            ),
            children: [
              {
                path: 'examiner-queue',
                element: (
                  <LazyPage>
                    <ExaminerQueuePage />
                  </LazyPage>
                ),
              },
            ],
          },
          {
            element: <RequirePermission anyOf={[PERMISSIONS.LICENSES_VIEW]} />,
            children: [
              {
                path: 'licenses',
                element: (
                  <LazyPage>
                    <LicensesInquiryPage />
                  </LazyPage>
                ),
              },
            ],
          },
          {
            element: <RequirePermission anyOf={[PERMISSIONS.DRIVERS_VIEW]} />,
            children: [
              {
                path: 'drivers',
                element: (
                  <LazyPage>
                    <DriversRegistryPage />
                  </LazyPage>
                ),
              },
            ],
          },
          {
            element: (
              <RequirePermission anyOf={[PERMISSIONS.DETENTIONS_VIEW, PERMISSIONS.DETENTIONS_CREATE]} />
            ),
            children: [
              {
                path: 'detentions',
                element: (
                  <LazyPage>
                    <DetentionsManagementPage />
                  </LazyPage>
                ),
              },
            ],
          },
          {
            element: <RequirePermission anyOf={[PERMISSIONS.INTERNATIONAL_LICENSES_VIEW]} />,
            children: [
              {
                path: 'international-licenses',
                element: (
                  <LazyPage>
                    <InternationalLicensesPage />
                  </LazyPage>
                ),
              },
            ],
          },
          {
            element: (
              <RequirePermission anyOf={[PERMISSIONS.NEWS_MANAGE, PERMISSIONS.NEWS_PUBLISH]} />
            ),
            children: [
              {
                path: 'news',
                element: (
                  <LazyPage>
                    <NewsManagementPage />
                  </LazyPage>
                ),
              },
            ],
          },
          {
            element: <RequirePermission anyOf={[PERMISSIONS.PEOPLE_VIEW, PERMISSIONS.PEOPLE_CREATE]} />,
            children: [
              {
                path: 'people',
                element: (
                  <LazyPage>
                    <PeopleManagementPage />
                  </LazyPage>
                ),
              },
              {
                path: 'people/:id',
                element: (
                  <LazyPage>
                    <PersonDetailsPage />
                  </LazyPage>
                ),
              },
            ],
          },
          {
            element: (
              <RequirePermission
                anyOf={[
                  PERMISSIONS.APPLICATION_TYPES_UPDATE,
                  PERMISSIONS.LICENSE_CLASSES_UPDATE,
                  PERMISSIONS.TEST_TYPES_UPDATE,
                  PERMISSIONS.SETTINGS_MANAGE,
                ]}
              />
            ),
            children: [
              {
                path: 'configuration',
                element: (
                  <LazyPage>
                    <ConfigurationPage />
                  </LazyPage>
                ),
              },
            ],
          },
          {
            element: <RequirePermission anyOf={[PERMISSIONS.USERS_VIEW, PERMISSIONS.USERS_MANAGE]} />,
            children: [
              {
                path: 'users',
                element: (
                  <LazyPage>
                    <UsersManagementPage />
                  </LazyPage>
                ),
              },
            ],
          },
          {
            element: (
              <RequirePermission anyOf={[PERMISSIONS.ROLES_MANAGE, PERMISSIONS.USERS_VIEW]} />
            ),
            children: [
              {
                path: 'roles',
                element: (
                  <LazyPage>
                    <RolesManagementPage />
                  </LazyPage>
                ),
              },
            ],
          },
          {
            element: <RequirePermission anyOf={[PERMISSIONS.AUDIT_VIEW]} />,
            children: [
              {
                path: 'audit-logs',
                element: (
                  <LazyPage>
                    <AuditLogsPage />
                  </LazyPage>
                ),
              },
            ],
          },
        ],
      },
    ],
  },
]);
