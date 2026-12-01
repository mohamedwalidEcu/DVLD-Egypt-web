import {
  APPLICATION_STATUS,
  APPOINTMENT_STATUS,
  CAIRO_TIMEZONE,
  DOCUMENT_STATUSES,
  PAYMENT_STATUS,
  PERMISSIONS,
  TEST_RESULTS,
} from '../../config/constants.js';
import { getCairoDateString, getCairoDayRange, getNow } from '../../shared/utils/cairoClock.js';
import { Application } from '../applications/application.model.js';
import { DocumentRecord } from '../documents/document.model.js';
import { DetainedLicense } from '../licensing/detainedLicense.model.js';
import { License } from '../licensing/license.model.js';
import { Payment } from '../payments/payment.model.js';
import { buildFullName, maskNationalId } from '../people/people.service.js';
import { Test } from '../testing/test.model.js';
import { TestAppointment } from '../testing/testAppointment.model.js';

function resolvePeriodBounds({ days = 30, from = null, to = null }) {
  const now = getNow();
  const todayStr = getCairoDateString(now);
  const { start: todayStart, end: todayEnd } = getCairoDayRange(todayStr);

  const rangeEnd = to ? new Date(to) : todayEnd;
  let rangeStart;
  if (from) {
    rangeStart = new Date(from);
  } else {
    const startRef = new Date(todayStart.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
    rangeStart = startRef;
  }

  return { now, todayStart, todayEnd, rangeStart, rangeEnd };
}

export async function getDashboardStats({ days = 30, from = null, to = null } = {}) {
  const { now, todayStart, todayEnd, rangeStart, rangeEnd } = resolvePeriodBounds({
    days,
    from,
    to,
  });
  const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const [
    newApplicationsToday,
    pendingReviewCount,
    inProgressCount,
    readyForIssuanceCount,
    todaysTestsCount,
    issuedLicensesPeriodCount,
    activeLicensesCount,
    expiringSoonLicensesCount,
    activeDetentionsCount,
    todaysRevenueAgg,
    periodRevenueAgg,
    appsByTypeAgg,
    appsByStatusAgg,
    testPassRatesAgg,
    revenueByDayAgg,
  ] = await Promise.all([
    Application.countDocuments({ applicationDate: { $gte: todayStart, $lte: todayEnd } }),
    Application.countDocuments({ status: APPLICATION_STATUS.SUBMITTED }),
    Application.countDocuments({ status: APPLICATION_STATUS.IN_PROGRESS }),
    Application.countDocuments({ status: APPLICATION_STATUS.READY_FOR_ISSUANCE }),
    TestAppointment.countDocuments({
      status: APPOINTMENT_STATUS.SCHEDULED,
      appointmentDate: { $gte: todayStart, $lte: todayEnd },
    }),
    License.countDocuments({ issueDate: { $gte: rangeStart, $lte: rangeEnd } }),
    License.countDocuments({ isActive: true, isDetained: false, expirationDate: { $gte: now } }),
    License.countDocuments({
      isActive: true,
      expirationDate: { $gte: now, $lte: in30Days },
    }),
    DetainedLicense.countDocuments({ isReleased: false }),
    Payment.aggregate([
      {
        $match: {
          status: PAYMENT_STATUS.PAID,
          paidAt: { $gte: todayStart, $lte: todayEnd },
        },
      },
      { $group: { _id: null, totalPiasters: { $sum: '$amountPiasters' } } },
    ]),
    Payment.aggregate([
      {
        $match: {
          status: PAYMENT_STATUS.PAID,
          paidAt: { $gte: rangeStart, $lte: rangeEnd },
        },
      },
      { $group: { _id: null, totalPiasters: { $sum: '$amountPiasters' } } },
    ]),
    Application.aggregate([
      { $match: { applicationDate: { $gte: rangeStart, $lte: rangeEnd } } },
      { $group: { _id: '$type', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Application.aggregate([
      { $match: { applicationDate: { $gte: rangeStart, $lte: rangeEnd } } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Test.aggregate([
      { $match: { conductedAt: { $gte: rangeStart, $lte: rangeEnd } } },
      {
        $lookup: {
          from: 'testtypes',
          localField: 'testTypeId',
          foreignField: '_id',
          as: 'testType',
        },
      },
      { $unwind: '$testType' },
      {
        $group: {
          _id: '$testType.code',
          total: { $sum: 1 },
          passed: {
            $sum: { $cond: [{ $eq: ['$result', TEST_RESULTS.PASS] }, 1, 0] },
          },
          failed: {
            $sum: { $cond: [{ $eq: ['$result', TEST_RESULTS.FAIL] }, 1, 0] },
          },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Payment.aggregate([
      {
        $match: {
          status: PAYMENT_STATUS.PAID,
          paidAt: { $gte: rangeStart, $lte: rangeEnd },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$paidAt',
              timezone: CAIRO_TIMEZONE,
            },
          },
          amountPiasters: { $sum: '$amountPiasters' },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
  ]);

  return {
    period: {
      days,
      from: rangeStart,
      to: rangeEnd,
    },
    kpis: {
      newApplicationsToday,
      pendingReviewCount,
      inProgressCount,
      readyForIssuanceCount,
      todaysTestsCount,
      issuedLicensesPeriodCount,
      activeLicensesCount,
      expiringSoonLicensesCount,
      activeDetentionsCount,
      todaysRevenuePiasters: todaysRevenueAgg[0]?.totalPiasters || 0,
      periodRevenuePiasters: periodRevenueAgg[0]?.totalPiasters || 0,
    },
    charts: {
      applicationsByType: appsByTypeAgg.map((row) => ({
        type: row._id,
        count: row.count,
      })),
      applicationsByStatus: appsByStatusAgg.map((row) => ({
        status: row._id,
        count: row.count,
      })),
      testPassRates: testPassRatesAgg.map((row) => ({
        testTypeCode: row._id,
        total: row.total,
        passed: row.passed,
        failed: row.failed,
        passRate: row.total > 0 ? Math.round((row.passed / row.total) * 100) : 0,
      })),
      revenueByDay: revenueByDayAgg.map((row) => ({
        date: row._id,
        amountPiasters: row.amountPiasters,
        count: row.count,
      })),
    },
  };
}

export async function getDashboardQueues(permissionsSet = new Set()) {
  const includeSensitive = permissionsSet.has(PERMISSIONS.PEOPLE_VIEW_SENSITIVE);
  const canViewApps =
    permissionsSet.has(PERMISSIONS.APPLICATIONS_VIEW) ||
    permissionsSet.has(PERMISSIONS.APPLICATIONS_REVIEW);
  const canViewTests =
    permissionsSet.has(PERMISSIONS.APPOINTMENTS_VIEW) ||
    permissionsSet.has(PERMISSIONS.TESTS_RECORD);
  const canReviewDocs = permissionsSet.has(PERMISSIONS.DOCUMENTS_REVIEW);
  const canViewDetentions = permissionsSet.has(PERMISSIONS.DETENTIONS_VIEW);

  const { start: todayStart, end: todayEnd } = getCairoDayRange(getCairoDateString());

  const [awaitingReviewRaw, readyForIssuanceRaw, todaysAppointmentsRaw, pendingDocsRaw, activeDetentionsRaw] =
    await Promise.all([
      canViewApps
        ? Application.find({ status: APPLICATION_STATUS.SUBMITTED })
            .sort({ applicationDate: 1 })
            .limit(10)
            .populate({ path: 'applicantPersonId', select: '_id nationalId name' })
            .lean()
        : Promise.resolve([]),
      canViewApps
        ? Application.find({ status: APPLICATION_STATUS.READY_FOR_ISSUANCE })
            .sort({ lastStatusDate: 1 })
            .limit(10)
            .populate({ path: 'applicantPersonId', select: '_id nationalId name' })
            .lean()
        : Promise.resolve([]),
      canViewTests
        ? TestAppointment.find({
            status: APPOINTMENT_STATUS.SCHEDULED,
            appointmentDate: { $gte: todayStart, $lte: todayEnd },
          })
            .sort({ appointmentDate: 1 })
            .limit(15)
            .populate({ path: 'personId', select: '_id nationalId name' })
            .populate({ path: 'testTypeId', select: '_id code title' })
            .lean()
        : Promise.resolve([]),
      canReviewDocs
        ? DocumentRecord.find({ status: DOCUMENT_STATUSES.PENDING_REVIEW })
            .sort({ createdAt: 1 })
            .limit(10)
            .populate({ path: 'personId', select: '_id nationalId name' })
            .lean()
        : Promise.resolve([]),
      canViewDetentions
        ? DetainedLicense.find({ isReleased: false })
            .sort({ detainDate: -1 })
            .limit(10)
            .populate({ path: 'personId', select: '_id nationalId name' })
            .populate({ path: 'licenseId', select: '_id licenseNumber' })
            .lean()
        : Promise.resolve([]),
    ]);

  const formatApplicant = (person) => {
    if (!person || typeof person !== 'object') return null;
    return {
      id: String(person._id),
      fullName: buildFullName(person.name),
      nationalId: includeSensitive ? person.nationalId : maskNationalId(person.nationalId),
    };
  };

  return {
    awaitingReview: awaitingReviewRaw.map((app) => ({
      id: String(app._id),
      applicationNumber: app.applicationNumber,
      type: app.type,
      channel: app.channel,
      applicationDate: app.applicationDate,
      applicant: formatApplicant(app.applicantPersonId),
    })),
    readyForIssuance: readyForIssuanceRaw.map((app) => ({
      id: String(app._id),
      applicationNumber: app.applicationNumber,
      type: app.type,
      lastStatusDate: app.lastStatusDate,
      applicant: formatApplicant(app.applicantPersonId),
    })),
    todaysAppointments: todaysAppointmentsRaw.map((appt) => ({
      id: String(appt._id),
      appointmentNumber: appt.appointmentNumber,
      applicationId: String(appt.applicationId),
      appointmentDate: appt.appointmentDate,
      testTypeCode: appt.testTypeId?.code || null,
      testTypeTitle: appt.testTypeId?.title || null,
      applicant: formatApplicant(appt.personId),
    })),
    pendingDocuments: pendingDocsRaw.map((doc) => ({
      id: String(doc._id),
      personId: doc.personId?._id ? String(doc.personId._id) : String(doc.personId),
      applicationId: doc.applicationId ? String(doc.applicationId) : null,
      type: doc.type,
      createdAt: doc.createdAt,
      applicant: formatApplicant(doc.personId),
    })),
    activeDetentions: activeDetentionsRaw.map((det) => ({
      id: String(det._id),
      detentionNumber: det.detentionNumber,
      licenseNumber: det.licenseId?.licenseNumber || null,
      fineFeesPiasters: det.fineFeesPiasters,
      detainDate: det.detainDate,
      driver: formatApplicant(det.personId),
    })),
  };
}
