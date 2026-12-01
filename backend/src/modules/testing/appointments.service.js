import {
  ACCOUNT_TYPES,
  APPLICATION_STATUS,
  APPLICATION_TYPE_CODES,
  APPOINTMENT_STATUS,
  DOCUMENT_STATUSES,
  DOCUMENT_TYPES,
  PAYMENT_PURPOSES,
  PAYMENT_STATUS,
  PERMISSIONS,
  TEST_RESULTS,
  TEST_TYPE_CODES,
} from '../../config/constants.js';
import { getNextSequence } from '../../shared/database/counters.model.js';
import { withTransaction } from '../../shared/database/transaction.js';
import { AppError } from '../../shared/errors/AppError.js';
import { ERROR_CODES } from '../../shared/errors/errorCodes.js';
import { Application, RetakeTestApplication } from '../applications/application.model.js';
import { buildActiveApplicationKey } from '../applications/eligibilityEngine.js';
import { applyStatusTransition, isFinalStatus } from '../applications/statusMachine.js';
import { recordActivity } from '../audit/audit.service.js';
import { notifyPersonCitizen } from '../notifications/notifications.service.js';
import { DocumentRecord } from '../documents/document.model.js';
import { Payment } from '../payments/payment.model.js';
import {
  collectCashPaymentInSession,
  createPaidCashPaymentInSession,
  createPendingOnlinePaymentInSession,
} from '../payments/payments.service.js';
import { maskNationalId } from '../people/people.service.js';
import { ApplicationType } from '../reference/applicationType.model.js';
import { TestType } from '../reference/testType.model.js';
import { Test } from './test.model.js';
import { TestAppointment } from './testAppointment.model.js';
import { TestSlot } from './testSlot.model.js';
import {
  cancelOpenAppointmentsForApplicationInSession,
  computeApplicationTestProgress,
  getBookingSettings,
  getEffectiveTestFeePiasters,
  getRequiredTestCodesForApplication,
  MAX_APPLICATION_NO_SHOWS,
} from './testing.helpers.js';

export function formatAppointmentResponse(appt, includeSensitive = false) {
  if (!appt) return null;
  const tt = appt.testTypeId && typeof appt.testTypeId === 'object' ? appt.testTypeId : null;
  const person = appt.personId && typeof appt.personId === 'object' ? appt.personId : null;
  const app = appt.applicationId && typeof appt.applicationId === 'object' ? appt.applicationId : null;
  const slot = appt.slotId && typeof appt.slotId === 'object' ? appt.slotId : null;

  return {
    id: String(appt._id),
    appointmentNumber: appt.appointmentNumber,
    applicationId: app ? String(app._id) : String(appt.applicationId),
    application: app
      ? {
          id: String(app._id),
          applicationNumber: app.applicationNumber,
          type: app.type,
          status: app.status,
        }
      : null,
    personId: person ? String(person._id) : String(appt.personId),
    applicant: person
      ? {
          id: String(person._id),
          personNumber: person.personNumber,
          fullName: [person.name?.first, person.name?.second, person.name?.third, person.name?.last]
            .filter(Boolean)
            .join(' '),
          nationalId: includeSensitive ? person.nationalId : maskNationalId(person.nationalId),
        }
      : null,
    testTypeId: tt ? String(tt._id) : String(appt.testTypeId),
    testType: tt
      ? {
          id: String(tt._id),
          code: tt.code,
          sequence: tt.sequence,
          title: tt.title,
        }
      : null,
    slotId: slot ? String(slot._id) : appt.slotId ? String(appt.slotId) : null,
    slot: slot
      ? {
          id: String(slot._id),
          location: slot.location,
          startsAt: slot.startsAt,
          endsAt: slot.endsAt,
          allowCitizenBooking:
            slot.allowCitizenBooking !== undefined ? Boolean(slot.allowCitizenBooking) : undefined,
        }
      : null,
    appointmentDate: appt.appointmentDate,
    status: appt.status,
    isLocked: Boolean(appt.isLocked),
    paidFeesPiasters: appt.paidFeesPiasters,
    paymentId: appt.paymentId ? String(appt.paymentId) : null,
    isCashAtUnit: appt.status === APPOINTMENT_STATUS.PENDING_PAYMENT && !appt.paymentId,
    retakeApplicationId: appt.retakeApplicationId ? String(appt.retakeApplicationId) : null,
    attemptNumber: appt.attemptNumber,
    holdExpiresAt: appt.holdExpiresAt || null,
    bookedByAccountType: appt.bookedByAccountType,
    rescheduleHistory: appt.rescheduleHistory || [],
    createdAt: appt.createdAt,
  };
}

async function assertBookingPreconditions(
  { applicationId, testTypeId, personId, accountType, staffPersonId, settings },
  session
) {
  const query = { _id: applicationId };
  if (accountType === ACCOUNT_TYPES.CITIZEN) {
    query.applicantPersonId = personId;
  }

  const application = await Application.findOne(query).session(session);
  if (!application) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Application not found');
  }

  if (accountType === ACCOUNT_TYPES.STAFF && String(application.applicantPersonId) === String(staffPersonId)) {
    throw new AppError(
      403,
      ERROR_CODES.SELF_PROCESSING_FORBIDDEN,
      'Staff members cannot book or manage appointments for their own applications'
    );
  }

  if (application.status !== APPLICATION_STATUS.IN_PROGRESS) {
    throw new AppError(
      409,
      ERROR_CODES.INVALID_STATUS_TRANSITION,
      'Appointments can only be booked while the application is in progress'
    );
  }

  const testType = await TestType.findById(testTypeId).session(session).lean();
  if (!testType) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Test type not found');
  }

  const requiredCodes = getRequiredTestCodesForApplication(application.type);
  if (!requiredCodes.includes(testType.code)) {
    throw new AppError(
      422,
      ERROR_CODES.NOT_ELIGIBLE,
      `Test type ${testType.code} is not part of application type ${application.type}`
    );
  }

  // Required accepted documents guard (OR-11, OR-12)
  if (application.type === APPLICATION_TYPE_CODES.NEW_LOCAL_LICENSE) {
    const acceptedDocs = await DocumentRecord.find({
      personId: application.applicantPersonId,
      status: DOCUMENT_STATUSES.ACCEPTED,
      type: { $in: [DOCUMENT_TYPES.NATIONAL_ID_COPY, DOCUMENT_TYPES.TRAINING_CERTIFICATE] },
    })
      .select('type')
      .session(session)
      .lean();
    const acceptedTypes = new Set(acceptedDocs.map((d) => d.type));
    if (
      !acceptedTypes.has(DOCUMENT_TYPES.NATIONAL_ID_COPY) ||
      !acceptedTypes.has(DOCUMENT_TYPES.TRAINING_CERTIFICATE)
    ) {
      throw new AppError(
        422,
        ERROR_CODES.DOCUMENTS_NOT_ACCEPTED,
        'National ID copy and training certificate must be accepted before booking tests'
      );
    }
  }

  // Sequential test guard (OR-13)
  const requiredTypes = await TestType.find({ code: { $in: requiredCodes } })
    .sort({ sequence: 1 })
    .session(session)
    .lean();

  const pastTests = await Test.find({ applicationId: application._id })
    .sort({ conductedAt: 1, createdAt: 1 })
    .session(session)
    .lean();

  for (const prevType of requiredTypes) {
    if (prevType.sequence >= testType.sequence) break;
    const prevPassed = pastTests.some(
      (t) => String(t.testTypeId) === String(prevType._id) && t.result === TEST_RESULTS.PASS
    );
    if (!prevPassed) {
      throw new AppError(
        422,
        ERROR_CODES.TEST_SEQUENCE_VIOLATION,
        `Prerequisite test (${prevType.code}) must be passed before booking ${testType.code}`
      );
    }
  }

  const typeTests = pastTests.filter((t) => String(t.testTypeId) === String(testType._id));
  const latestTest = typeTests.length > 0 ? typeTests[typeTests.length - 1] : null;

  if (latestTest?.result === TEST_RESULTS.PASS) {
    throw new AppError(422, ERROR_CODES.NOT_ELIGIBLE, 'Applicant has already passed this test');
  }

  if (
    accountType === ACCOUNT_TYPES.CITIZEN &&
    settings &&
    !settings.citizenSelfBookingTestTypes.includes(testType.code)
  ) {
    throw new AppError(
      403,
      ERROR_CODES.CITIZEN_BOOKING_DISABLED,
      `Citizen self-booking is disabled for ${testType.code}`
    );
  }

  const openAppt = await TestAppointment.findOne({
    applicationId: application._id,
    testTypeId: testType._id,
    isOpen: true,
  })
    .session(session)
    .lean();

  if (openAppt) {
    throw new AppError(
      409,
      ERROR_CODES.APPOINTMENT_ALREADY_OPEN,
      'An open appointment already exists for this test'
    );
  }

  return { application, testType, pastTypeTestsCount: typeTests.length, latestTest };
}

async function reserveSlotAndResolveDate(
  { slotId, appointmentDate, testType, accountType, settings },
  session
) {
  if (accountType === ACCOUNT_TYPES.CITIZEN) {
    if (!settings.citizenSelfBookingTestTypes.includes(testType.code)) {
      throw new AppError(
        403,
        ERROR_CODES.CITIZEN_BOOKING_DISABLED,
        `Citizen self-booking is disabled for ${testType.code}`
      );
    }
    if (!slotId) {
      throw new AppError(
        400,
        ERROR_CODES.VALIDATION_ERROR,
        'slotId is required for citizen self-booking'
      );
    }
  }

  if (!slotId) {
    if (!appointmentDate) {
      throw new AppError(
        400,
        ERROR_CODES.VALIDATION_ERROR,
        'Either slotId or appointmentDate is required'
      );
    }
    return { reservedSlot: null, resolvedDate: new Date(appointmentDate) };
  }

  const slotCandidate = await TestSlot.findOne({
    _id: slotId,
    testTypeId: testType._id,
  })
    .session(session)
    .lean();

  if (!slotCandidate || !slotCandidate.isActive) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Test slot not found or inactive');
  }

  if (accountType === ACCOUNT_TYPES.CITIZEN) {
    if (!slotCandidate.allowCitizenBooking) {
      throw new AppError(
        403,
        ERROR_CODES.CITIZEN_BOOKING_DISABLED,
        'Citizen self-booking is disabled for this slot'
      );
    }
    const now = Date.now();
    const leadMs = Math.max(0, Number(settings.minLeadHours || 0)) * 60 * 60 * 1000;
    const minTime = now + leadMs;
    const maxTime = now + settings.maxDaysAhead * 24 * 60 * 60 * 1000;
    const slotTime = new Date(slotCandidate.startsAt).getTime();
    const slotEndTime = new Date(slotCandidate.endsAt || slotCandidate.startsAt).getTime();
    if (slotEndTime <= now || slotTime > maxTime || (leadMs > 0 && slotTime < minTime)) {
      throw new AppError(
        422,
        ERROR_CODES.NOT_ELIGIBLE,
        'Selected slot falls outside the allowed citizen booking window'
      );
    }
  }

  // Atomic conditional increment guarantees zero overbooking under parallel Promise.all contention
  const reservedSlot = await TestSlot.findOneAndUpdate(
    {
      _id: slotId,
      testTypeId: testType._id,
      isActive: true,
      $expr: { $lt: ['$bookedCount', '$capacity'] },
    },
    { $inc: { bookedCount: 1 } },
    { new: true, session }
  );

  if (!reservedSlot) {
    throw new AppError(409, ERROR_CODES.SLOT_FULL, 'This appointment slot has reached full capacity');
  }

  return { reservedSlot, resolvedDate: reservedSlot.startsAt };
}

/**
 * T3: Books an initial test appointment (or post-no-show rebook without a new retake app).
 */
export async function bookAppointment(
  {
    applicationId,
    testTypeId,
    slotId = null,
    appointmentDate = null,
    collectCashNow = false,
    idempotencyKey = undefined,
  },
  { userId, personId, accountType, permissionsSet = new Set() },
  auditMeta
) {
  return withTransaction(async (session) => {
    const settings = await getBookingSettings(session);
    const { application, testType, pastTypeTestsCount, latestTest } = await assertBookingPreconditions(
      { applicationId, testTypeId, personId, accountType, staffPersonId: personId, settings },
      session
    );

    // Detect whether this booking is a rebook after an exam absence (no_show) on this exam type
    const [typeMeaningfulAppts, typeNoShowCount] = await Promise.all([
      TestAppointment.find({
        applicationId: application._id,
        testTypeId: testType._id,
        status: { $in: [APPOINTMENT_STATUS.NO_SHOW, APPOINTMENT_STATUS.COMPLETED] },
      })
        .sort({ createdAt: -1 })
        .session(session)
        .lean(),
      TestAppointment.countDocuments({
        applicationId: application._id,
        testTypeId: testType._id,
        status: APPOINTMENT_STATUS.NO_SHOW,
      }).session(session),
    ]);

    if (typeNoShowCount >= MAX_APPLICATION_NO_SHOWS) {
      throw new AppError(
        409,
        ERROR_CODES.INVALID_STATUS_TRANSITION,
        'Maximum allowed exam absences (3) reached for this test'
      );
    }

    const isNoShowRebook = typeMeaningfulAppts[0]?.status === APPOINTMENT_STATUS.NO_SHOW;
    const isFreeFirstNoShowRebook = isNoShowRebook && typeNoShowCount === 1;

    // If the latest attempt failed, check if there is already an active (paid) RETAKE_TEST after a no-show (A-7)
    let reuseRetakeApp = null;
    if (latestTest?.result === TEST_RESULTS.FAIL) {
      reuseRetakeApp = await RetakeTestApplication.findOne({
        originalApplicationId: application._id,
        testTypeId: testType._id,
        status: APPLICATION_STATUS.IN_PROGRESS,
      }).session(session);

      if (!reuseRetakeApp) {
        throw new AppError(
          422,
          ERROR_CODES.NOT_ELIGIBLE,
          'Previous test attempt failed; a retake test application is required',
          [{ code: 'RETAKE_REQUIRED', failedTestId: String(latestTest._id), testNumber: latestTest.testNumber }]
        );
      }
    }

    const { reservedSlot, resolvedDate } = await reserveSlotAndResolveDate(
      { slotId, appointmentDate, testType, accountType, settings },
      session
    );

    const testFeePiasters = getEffectiveTestFeePiasters(testType, application.licenseClassId);
    const appointmentNumber = await getNextSequence('appointment', session, 300001);

    // 1st absence rule: free rebook with 0 fees, scheduled immediately without invoice
    if (isFreeFirstNoShowRebook) {
      const [freeAppointment] = await TestAppointment.create(
        [
          {
            appointmentNumber,
            applicationId: application._id,
            personId: application.applicantPersonId,
            testTypeId: testType._id,
            slotId: reservedSlot ? reservedSlot._id : null,
            appointmentDate: resolvedDate,
            status: APPOINTMENT_STATUS.SCHEDULED,
            isOpen: true,
            isLocked: false,
            paidFeesPiasters: 0,
            paymentId: null,
            retakeApplicationId: reuseRetakeApp ? reuseRetakeApp._id : null,
            attemptNumber: pastTypeTestsCount + 1,
            holdExpiresAt: null,
            bookedByAccountType: accountType,
            createdBy: userId,
            updatedBy: userId,
          },
        ],
        { session }
      );

      await recordActivity(
        {
          actorUserId: userId,
          actorAccountType: accountType,
          action: 'appointment.rebooked_free_no_show',
          entityType: 'TestAppointment',
          entityId: freeAppointment._id,
          summary: {
            ar: `إعادة حجز مجانية بعد التغيب الأول لموعد الاختبار #${appointmentNumber} (${testType.title.ar})`,
            en: `Free first-absence rebook for ${testType.title.en} appointment #${appointmentNumber}`,
          },
          changes: {
            after: {
              appointmentNumber,
              applicationNumber: application.applicationNumber,
              testTypeCode: testType.code,
              status: freeAppointment.status,
              paidFeesPiasters: 0,
            },
          },
          meta: auditMeta,
        },
        session
      );

      await notifyPersonCitizen(
        {
          personId: application.applicantPersonId,
          templateKey: 'appointment.booked',
          params: {
            appointmentNumber,
            testTypeCode: testType.code,
            appointmentDate: freeAppointment.appointmentDate,
          },
          link: '/portal/appointments',
        },
        session
      );

      const populatedFree = await TestAppointment.findById(freeAppointment._id)
        .session(session)
        .populate({ path: 'testTypeId', select: '_id code sequence title' })
        .populate({ path: 'slotId', select: '_id location startsAt endsAt' })
        .lean();

      return {
        appointment: formatAppointmentResponse(populatedFree, true),
        paymentId: null,
        paymentStatus: 'waived_first_no_show',
        amountPiasters: 0,
        isFreeNoShowRebook: true,
      };
    }

    const settleCashNow =
      accountType === ACCOUNT_TYPES.STAFF &&
      collectCashNow === true &&
      permissionsSet.has(PERMISSIONS.PAYMENTS_COLLECT_CASH);

    const isCashAtUnitBooking =
      accountType === ACCOUNT_TYPES.STAFF &&
      !settleCashNow &&
      (!settings.citizenSelfBookingTestTypes.includes(testType.code) ||
        reservedSlot?.allowCitizenBooking === false);

    const holdExpiresAt =
      settleCashNow || isCashAtUnitBooking
        ? null
        : new Date(Date.now() + settings.holdMinutes * 60 * 1000);

    const [appointment] = await TestAppointment.create(
      [
        {
          appointmentNumber,
          applicationId: application._id,
          personId: application.applicantPersonId,
          testTypeId: testType._id,
          slotId: reservedSlot ? reservedSlot._id : null,
          appointmentDate: resolvedDate,
          status: settleCashNow ? APPOINTMENT_STATUS.SCHEDULED : APPOINTMENT_STATUS.PENDING_PAYMENT,
          isOpen: true,
          isLocked: false,
          paidFeesPiasters: settleCashNow ? testFeePiasters : 0,
          retakeApplicationId: reuseRetakeApp ? reuseRetakeApp._id : null,
          attemptNumber: pastTypeTestsCount + 1,
          holdExpiresAt,
          bookedByAccountType: accountType,
          createdBy: userId,
          updatedBy: userId,
        },
      ],
      { session }
    );

    let payment = null;
    if (!isCashAtUnitBooking) {
      const feeItem = {
        purpose: PAYMENT_PURPOSES.TEST_FEE,
        target: { kind: 'testAppointment', id: appointment._id },
        amountPiasters: testFeePiasters,
        description: testType.title,
      };

      payment = settleCashNow
        ? await createPaidCashPaymentInSession(
            {
              applicationId: application._id,
              payerPersonId: application.applicantPersonId,
              items: [feeItem],
              staffUserId: userId,
              idempotencyKey,
            },
            session
          )
        : await createPendingOnlinePaymentInSession(
            {
              applicationId: application._id,
              payerPersonId: application.applicantPersonId,
              items: [feeItem],
              actorUserId: userId,
              idempotencyKey,
              expiresInMinutes: settings.holdMinutes,
            },
            session
          );

      appointment.paymentId = payment._id;
      await appointment.save({ session });
    }

    await recordActivity(
      {
        actorUserId: userId,
        actorAccountType: accountType,
        action: 'appointment.booked',
        entityType: 'TestAppointment',
        entityId: appointment._id,
        summary: {
          ar: `حجز موعد اختبار #${appointmentNumber} (${testType.title.ar})`,
          en: `Booked ${testType.title.en} appointment #${appointmentNumber}`,
        },
        changes: {
          after: {
            appointmentNumber,
            applicationNumber: application.applicationNumber,
            testTypeCode: testType.code,
            status: appointment.status,
          },
        },
        meta: auditMeta,
      },
      session
    );

    await notifyPersonCitizen(
      {
        personId: application.applicantPersonId,
        templateKey: 'appointment.booked',
        params: {
          appointmentNumber,
          testTypeCode: testType.code,
          appointmentDate: appointment.appointmentDate,
        },
        link: '/portal/appointments',
      },
      session
    );

    const populated = await TestAppointment.findById(appointment._id)
      .session(session)
      .populate({ path: 'testTypeId', select: '_id code sequence title' })
      .populate({ path: 'slotId', select: '_id location startsAt endsAt' })
      .lean();

    return {
      appointment: formatAppointmentResponse(populated, true),
      paymentId: payment ? String(payment._id) : null,
      paymentStatus: payment ? payment.status : 'cash_at_unit',
      amountPiasters: payment ? payment.amountPiasters : testFeePiasters,
    };
  });
}

/**
 * T3 Retake: Creates RETAKE_TEST application + new TestAppointment + combined 2-item Payment atomically (OR-20).
 */
export async function bookRetakeAndCreateApplication(
  {
    failedTestId = null,
    previousTestNumber = null,
    slotId = null,
    appointmentDate = null,
    collectCashNow = false,
    idempotencyKey = undefined,
  },
  { userId, personId, accountType, permissionsSet = new Set() },
  auditMeta
) {
  return withTransaction(async (session) => {
    const failedQuery = failedTestId
      ? { _id: failedTestId }
      : { testNumber: Number(previousTestNumber) };
    if (accountType === ACCOUNT_TYPES.CITIZEN) {
      failedQuery.personId = personId;
    }

    const failedTest = await Test.findOne(failedQuery).session(session).lean();
    if (!failedTest) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Failed test record not found');
    }

    if (failedTest.result !== TEST_RESULTS.FAIL) {
      throw new AppError(
        422,
        ERROR_CODES.TEST_NOT_FAILED,
        'Retake applications can only be created from a failed test'
      );
    }

    const settings = await getBookingSettings(session);
    const { application, testType, pastTypeTestsCount, latestTest } = await assertBookingPreconditions(
      {
        applicationId: failedTest.applicationId,
        testTypeId: failedTest.testTypeId,
        personId: accountType === ACCOUNT_TYPES.CITIZEN ? personId : failedTest.personId,
        accountType,
        staffPersonId: personId,
        settings,
      },
      session
    );

    if (!latestTest || String(latestTest._id) !== String(failedTest._id)) {
      throw new AppError(
        422,
        ERROR_CODES.NOT_ELIGIBLE,
        'Only the latest failed attempt for this test can be used to book a retake'
      );
    }

    const retakeAppType = await ApplicationType.findOne({
      code: APPLICATION_TYPE_CODES.RETAKE_TEST,
    })
      .session(session)
      .lean();
    if (!retakeAppType) {
      throw new AppError(500, ERROR_CODES.INTERNAL_ERROR, 'RETAKE_TEST type configuration missing');
    }

    const { reservedSlot, resolvedDate } = await reserveSlotAndResolveDate(
      { slotId, appointmentDate, testType, accountType, settings },
      session
    );

    const retakeFeePiasters = retakeAppType.feePiasters;
    const testFeePiasters = getEffectiveTestFeePiasters(testType, application.licenseClassId);
    const settleCashNow =
      accountType === ACCOUNT_TYPES.STAFF &&
      collectCashNow === true &&
      permissionsSet.has(PERMISSIONS.PAYMENTS_COLLECT_CASH);

    const retakeAppNumber = await getNextSequence('application', session, 100001);
    const activeKey = buildActiveApplicationKey({
      type: APPLICATION_TYPE_CODES.RETAKE_TEST,
      originalApplicationId: application._id,
      testTypeId: testType._id,
    });

    const initialRetakeStatus = settleCashNow
      ? APPLICATION_STATUS.IN_PROGRESS
      : APPLICATION_STATUS.PENDING_PAYMENT;

    const [retakeApplication] = await RetakeTestApplication.create(
      [
        {
          applicationNumber: retakeAppNumber,
          type: APPLICATION_TYPE_CODES.RETAKE_TEST,
          applicationTypeId: retakeAppType._id,
          applicantPersonId: application.applicantPersonId,
          applicationDate: new Date(),
          status: initialRetakeStatus,
          lastStatusDate: new Date(),
          statusHistory: [
            {
              from: null,
              to: initialRetakeStatus,
              at: new Date(),
              by: userId,
              reason: `Retake for test #${failedTest.testNumber}`,
            },
          ],
          channel: accountType === ACCOUNT_TYPES.CITIZEN ? 'portal' : 'counter',
          fees: {
            applicationFeePiasters: retakeFeePiasters,
            paidApplicationFeePiasters: settleCashNow ? retakeFeePiasters : 0,
          },
          activeKey,
          originalApplicationId: application._id,
          failedTestId: failedTest._id,
          testTypeId: testType._id,
          createdBy: userId,
          updatedBy: userId,
        },
      ],
      { session }
    );

    const appointmentNumber = await getNextSequence('appointment', session, 300001);
    const holdExpiresAt = settleCashNow
      ? null
      : new Date(Date.now() + settings.holdMinutes * 60 * 1000);

    const [appointment] = await TestAppointment.create(
      [
        {
          appointmentNumber,
          applicationId: application._id,
          personId: application.applicantPersonId,
          testTypeId: testType._id,
          slotId: reservedSlot ? reservedSlot._id : null,
          appointmentDate: resolvedDate,
          status: settleCashNow ? APPOINTMENT_STATUS.SCHEDULED : APPOINTMENT_STATUS.PENDING_PAYMENT,
          isOpen: true,
          isLocked: false,
          paidFeesPiasters: settleCashNow ? testFeePiasters : 0,
          retakeApplicationId: retakeApplication._id,
          attemptNumber: pastTypeTestsCount + 1,
          holdExpiresAt,
          bookedByAccountType: accountType,
          createdBy: userId,
          updatedBy: userId,
        },
      ],
      { session }
    );

    const items = [
      {
        purpose: PAYMENT_PURPOSES.APPLICATION_FEE,
        target: { kind: 'application', id: retakeApplication._id },
        amountPiasters: retakeFeePiasters,
        description: retakeAppType.title,
      },
      {
        purpose: PAYMENT_PURPOSES.TEST_FEE,
        target: { kind: 'testAppointment', id: appointment._id },
        amountPiasters: testFeePiasters,
        description: testType.title,
      },
    ];

    const payment = settleCashNow
      ? await createPaidCashPaymentInSession(
          {
            applicationId: retakeApplication._id,
            payerPersonId: application.applicantPersonId,
            items,
            staffUserId: userId,
            idempotencyKey,
          },
          session
        )
      : await createPendingOnlinePaymentInSession(
          {
            applicationId: retakeApplication._id,
            payerPersonId: application.applicantPersonId,
            items,
            actorUserId: userId,
            idempotencyKey,
            expiresInMinutes: settings.holdMinutes,
          },
          session
        );

    appointment.paymentId = payment._id;
    await appointment.save({ session });

    await recordActivity(
      {
        actorUserId: userId,
        actorAccountType: accountType,
        action: 'appointment.retake_booked',
        entityType: 'TestAppointment',
        entityId: appointment._id,
        summary: {
          ar: `حجز إعادة اختبار #${appointmentNumber} (طلب إعادة #${retakeAppNumber})`,
          en: `Booked retake appointment #${appointmentNumber} (Retake app #${retakeAppNumber})`,
        },
        changes: {
          after: {
            failedTestNumber: failedTest.testNumber,
            retakeApplicationNumber: retakeAppNumber,
            appointmentNumber,
          },
        },
        meta: auditMeta,
      },
      session
    );

    await notifyPersonCitizen(
      {
        personId: application.applicantPersonId,
        templateKey: 'appointment.booked',
        params: {
          appointmentNumber,
          testTypeCode: testType.code,
          appointmentDate: appointment.appointmentDate,
        },
        link: '/portal/appointments',
      },
      session
    );

    const populatedAppt = await TestAppointment.findById(appointment._id)
      .session(session)
      .populate({ path: 'testTypeId', select: '_id code sequence title' })
      .populate({ path: 'slotId', select: '_id location startsAt endsAt' })
      .lean();

    return {
      retakeApplicationId: String(retakeApplication._id),
      retakeApplicationNumber: retakeAppNumber,
      appointment: formatAppointmentResponse(populatedAppt, true),
      paymentId: String(payment._id),
      paymentStatus: payment.status,
      amountPiasters: payment.amountPiasters,
    };
  });
}

export async function listAppointments({
  filter = {},
  page = 1,
  limit = 20,
  permissionsSet = new Set(),
  forceSensitive = false,
}) {
  const skip = (page - 1) * limit;
  const includeSensitive = forceSensitive || permissionsSet.has(PERMISSIONS.PEOPLE_VIEW_SENSITIVE);

  const [items, total, bookingSettings] = await Promise.all([
    TestAppointment.find(filter)
      .sort({ createdAt: -1, appointmentNumber: -1 })
      .skip(skip)
      .limit(limit)
      .populate({ path: 'testTypeId', select: '_id code sequence title feePiasters feeOverrides' })
      .populate({ path: 'personId', select: '_id personNumber nationalId name' })
      .populate({ path: 'applicationId', select: '_id applicationNumber type status licenseClassId' })
      .populate({ path: 'slotId', select: '_id location startsAt endsAt allowCitizenBooking' })
      .lean(),
    TestAppointment.countDocuments(filter),
    getBookingSettings(),
  ]);

  const noShowAppIds = [
    ...new Set(
      items
        .filter((a) => a.status === APPOINTMENT_STATUS.NO_SHOW && a.applicationId)
        .map((a) => String(a.applicationId._id || a.applicationId))
    ),
  ];

  const appAppointmentsMap = new Map();
  if (noShowAppIds.length > 0) {
    const relatedAppts = await TestAppointment.find({
      applicationId: { $in: noShowAppIds },
    })
      .select('_id applicationId testTypeId status isOpen createdAt')
      .sort({ createdAt: -1 })
      .lean();

    for (const rel of relatedAppts) {
      const appKey = String(rel.applicationId);
      if (!appAppointmentsMap.has(appKey)) {
        appAppointmentsMap.set(appKey, []);
      }
      appAppointmentsMap.get(appKey).push(rel);
    }
  }

  const selfBookSet = new Set(bookingSettings.citizenSelfBookingTestTypes);

  return {
    items: items.map((a) => {
      const formatted = formatAppointmentResponse(a, includeSensitive);
      const tt = a.testTypeId && typeof a.testTypeId === 'object' ? a.testTypeId : null;
      const app = a.applicationId && typeof a.applicationId === 'object' ? a.applicationId : null;

      if (formatted.testType && tt) {
        formatted.testType.feePiasters = getEffectiveTestFeePiasters(tt, app?.licenseClassId);
        formatted.canCitizenSelfBook =
          selfBookSet.has(tt.code) && a.slotId?.allowCitizenBooking !== false;
      }

      if (a.status === APPOINTMENT_STATUS.NO_SHOW && app && tt) {
        const appIdStr = String(app._id);
        const typeIdStr = String(tt._id);
        const allForApp = appAppointmentsMap.get(appIdStr) || [];
        const noShowCount = allForApp.filter(
          (r) => String(r.testTypeId) === typeIdStr && r.status === APPOINTMENT_STATUS.NO_SHOW
        ).length;
        const activeOrMeaningfulForTest = allForApp.filter(
          (r) =>
            String(r.testTypeId) === typeIdStr &&
            (r.isOpen === true ||
              r.status === APPOINTMENT_STATUS.COMPLETED ||
              r.status === APPOINTMENT_STATUS.NO_SHOW)
        );
        const isLatestForTest =
          activeOrMeaningfulForTest.length > 0 &&
          String(activeOrMeaningfulForTest[0]._id) === String(a._id);

        formatted.noShowCount = noShowCount;
        formatted.canRebook =
          app.status === APPLICATION_STATUS.IN_PROGRESS &&
          isLatestForTest &&
          noShowCount < MAX_APPLICATION_NO_SHOWS;
        formatted.rebookRequiresFee = noShowCount >= 2;
      }

      return formatted;
    }),
    total,
  };
}

export async function rescheduleAppointment(
  appointmentId,
  { slotId = null, appointmentDate = null, collectCashNow = false },
  { userId, personId, accountType, permissionsSet = new Set() },
  auditMeta
) {
  return withTransaction(async (session) => {
    const query = { _id: appointmentId };
    if (accountType === ACCOUNT_TYPES.CITIZEN) {
      query.personId = personId;
    }

    const appt = await TestAppointment.findOne(query).session(session);
    if (!appt) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Appointment not found');
    }

    if (accountType === ACCOUNT_TYPES.STAFF && String(appt.personId) === String(personId)) {
      throw new AppError(
        403,
        ERROR_CODES.SELF_PROCESSING_FORBIDDEN,
        'Staff cannot reschedule their own appointments'
      );
    }

    if (
      appt.isLocked ||
      ![APPOINTMENT_STATUS.PENDING_PAYMENT, APPOINTMENT_STATUS.SCHEDULED].includes(appt.status)
    ) {
      throw new AppError(409, ERROR_CODES.APPOINTMENT_LOCKED, 'Locked or closed appointment cannot be rescheduled');
    }

    if (appt.slotId && slotId && String(appt.slotId) === String(slotId)) {
      throw new AppError(
        422,
        ERROR_CODES.VALIDATION_ERROR,
        'Cannot reschedule to the currently booked slot'
      );
    }

    const settings = await getBookingSettings(session);
    if (accountType === ACCOUNT_TYPES.CITIZEN) {
      const hoursUntilAppt = (appt.appointmentDate.getTime() - Date.now()) / (1000 * 60 * 60);
      if (hoursUntilAppt < settings.rescheduleCutoffHours) {
        throw new AppError(
          422,
          ERROR_CODES.RESCHEDULE_WINDOW_CLOSED,
          'Reschedule cutoff window has passed'
        );
      }
    }

    const testType = await TestType.findById(appt.testTypeId).session(session).lean();
    const { reservedSlot, resolvedDate } = await reserveSlotAndResolveDate(
      { slotId, appointmentDate, testType, accountType, settings },
      session
    );

    // Release old slot seat if applicable
    if (appt.slotId) {
      await TestSlot.updateOne(
        { _id: appt.slotId, bookedCount: { $gt: 0 } },
        { $inc: { bookedCount: -1 } },
        { session }
      );
    }

    const fromDate = appt.appointmentDate;
    appt.slotId = reservedSlot ? reservedSlot._id : null;
    appt.appointmentDate = resolvedDate;
    appt.rescheduleHistory.push({
      fromDate,
      toDate: resolvedDate,
      by: userId,
      at: new Date(),
    });
    appt.updatedBy = userId;
    await appt.save({ session });

    if (
      collectCashNow === true &&
      accountType === ACCOUNT_TYPES.STAFF &&
      permissionsSet.has(PERMISSIONS.PAYMENTS_COLLECT_CASH) &&
      appt.status === APPOINTMENT_STATUS.PENDING_PAYMENT
    ) {
      await collectCashPaymentInSession(
        {
          applicationId: appt.applicationId,
          appointmentId: appt._id,
          purpose: PAYMENT_PURPOSES.TEST_FEE,
          staffUserId: userId,
          staffPersonId: personId,
        },
        auditMeta,
        session
      );
    }

    await recordActivity(
      {
        actorUserId: userId,
        actorAccountType: accountType,
        action: 'appointment.rescheduled',
        entityType: 'TestAppointment',
        entityId: appt._id,
        summary: {
          ar: `إعادة جدولة موعد الاختبار #${appt.appointmentNumber}`,
          en: `Rescheduled appointment #${appt.appointmentNumber}`,
        },
        changes: { fromDate, toDate: resolvedDate },
        meta: auditMeta,
      },
      session
    );

    await notifyPersonCitizen(
      {
        personId: appt.personId,
        templateKey: 'appointment.rescheduled',
        params: {
          appointmentNumber: appt.appointmentNumber,
          appointmentDate: resolvedDate,
        },
        link: '/portal/appointments',
      },
      session
    );

    const populated = await TestAppointment.findById(appt._id)
      .session(session)
      .populate({ path: 'testTypeId', select: '_id code sequence title' })
      .populate({ path: 'slotId', select: '_id location startsAt endsAt' })
      .lean();

    return formatAppointmentResponse(populated, true);
  });
}

export async function cancelAppointment(
  appointmentId,
  { reason = null },
  { userId, personId, accountType },
  auditMeta
) {
  return withTransaction(async (session) => {
    const query = { _id: appointmentId };
    if (accountType === ACCOUNT_TYPES.CITIZEN) {
      query.personId = personId;
    }

    const appt = await TestAppointment.findOne(query).session(session);
    if (!appt) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Appointment not found');
    }

    if (appt.isLocked || !appt.isOpen) {
      throw new AppError(409, ERROR_CODES.APPOINTMENT_LOCKED, 'Closed or locked appointment cannot be cancelled');
    }

    if (
      accountType === ACCOUNT_TYPES.CITIZEN &&
      (appt.status !== APPOINTMENT_STATUS.PENDING_PAYMENT || (appt.paidFeesPiasters || 0) > 0)
    ) {
      throw new AppError(
        409,
        ERROR_CODES.APPOINTMENT_LOCKED,
        'Paid appointments cannot be cancelled; please reschedule instead'
      );
    }

    let freedSlotId = null;
    if (appt.slotId) {
      freedSlotId = appt.slotId;
      await TestSlot.updateOne(
        { _id: appt.slotId, bookedCount: { $gt: 0 } },
        { $inc: { bookedCount: -1 } },
        { session }
      );
    }

    appt.status = APPOINTMENT_STATUS.CANCELLED;
    appt.isOpen = undefined;
    appt.cancellation = { by: userId, at: new Date(), reason };
    appt.updatedBy = userId;
    await appt.save({ session });

    if (appt.paymentId) {
      await Payment.updateOne(
        { _id: appt.paymentId, status: PAYMENT_STATUS.PENDING },
        { $set: { status: PAYMENT_STATUS.CANCELLED, updatedBy: userId } },
        { session }
      );
    }

    if (appt.retakeApplicationId) {
      const retakeApp = await Application.findById(appt.retakeApplicationId).session(session);
      if (retakeApp && !isFinalStatus(retakeApp.status)) {
        applyStatusTransition(retakeApp, APPLICATION_STATUS.CANCELLED, userId, reason || 'Appointment cancelled');
        retakeApp.cancellationReason = reason || null;
        retakeApp.updatedBy = userId;
        await retakeApp.save({ session });
      }
    }

    await recordActivity(
      {
        actorUserId: userId,
        actorAccountType: accountType,
        action: 'appointment.cancelled',
        entityType: 'TestAppointment',
        entityId: appt._id,
        summary: {
          ar: `إلغاء موعد الاختبار #${appt.appointmentNumber}`,
          en: `Cancelled appointment #${appt.appointmentNumber}`,
        },
        changes: { reason },
        meta: auditMeta,
      },
      session
    );

    await notifyPersonCitizen(
      {
        personId: appt.personId,
        templateKey: 'appointment.cancelled',
        params: {
          appointmentNumber: appt.appointmentNumber,
          reason: reason || '',
        },
        link: '/portal/appointments',
      },
      session
    );

    if (freedSlotId) {
      const freedSlot = await TestSlot.findById(freedSlotId).session(session);
      if (freedSlot && freedSlot.isActive && !freedSlot.allowCitizenBooking) {
        await autoAssignSlotToWaitingApplicantsInSession(
          freedSlot,
          userId,
          auditMeta,
          session,
          { excludeApplicationIds: [String(appt.applicationId)] }
        );
      }
    }

    return formatAppointmentResponse(appt, true);
  });
}

export async function markAppointmentNoShow(
  appointmentId,
  { staffUserId, staffPersonId },
  auditMeta
) {
  return withTransaction(async (session) => {
    const appt = await TestAppointment.findById(appointmentId).session(session);
    if (!appt) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Appointment not found');
    }

    if (String(appt.personId) === String(staffPersonId)) {
      throw new AppError(403, ERROR_CODES.SELF_PROCESSING_FORBIDDEN, 'Cannot mark no-show on own appointment');
    }

    if (appt.isLocked || appt.status !== APPOINTMENT_STATUS.SCHEDULED) {
      throw new AppError(409, ERROR_CODES.APPOINTMENT_LOCKED, 'Only scheduled unlocked appointments can be marked no-show');
    }

    if (appt.appointmentDate.getTime() > Date.now()) {
      throw new AppError(
        422,
        ERROR_CODES.APPOINTMENT_TIME_NOT_REACHED,
        'Appointment cannot be marked as no-show before the scheduled appointment time'
      );
    }

    appt.status = APPOINTMENT_STATUS.NO_SHOW;
    appt.isLocked = true;
    appt.isOpen = undefined;
    appt.updatedBy = staffUserId;
    await appt.save({ session });

    const [noShowCount, ownerApp, testType] = await Promise.all([
      TestAppointment.countDocuments({
        applicationId: appt.applicationId,
        testTypeId: appt.testTypeId,
        status: APPOINTMENT_STATUS.NO_SHOW,
      }).session(session),
      Application.findById(appt.applicationId).session(session),
      TestType.findById(appt.testTypeId).session(session).lean(),
    ]);

    await recordActivity(
      {
        actorUserId: staffUserId,
        actorAccountType: ACCOUNT_TYPES.STAFF,
        action: 'appointment.no_show',
        entityType: 'TestAppointment',
        entityId: appt._id,
        summary: {
          ar: `تسجيل تغيب رقم (${noShowCount}) عن موعد الاختبار #${appt.appointmentNumber}`,
          en: `Marked appointment #${appt.appointmentNumber} as no-show (#${noShowCount})`,
        },
        changes: {
          after: {
            appointmentNumber: appt.appointmentNumber,
            noShowCount,
          },
        },
        meta: auditMeta,
      },
      session
    );

    let applicationCancelled = false;

    // 3rd absence rule: cancel the entire parent license application automatically
    if (noShowCount >= MAX_APPLICATION_NO_SHOWS && ownerApp && !isFinalStatus(ownerApp.status)) {
      const cancelReasonCode = 'AUTO_CANCELLED_NO_SHOW_LIMIT';
      applyStatusTransition(
        ownerApp,
        APPLICATION_STATUS.CANCELLED,
        staffUserId,
        cancelReasonCode
      );
      ownerApp.cancellationReason = cancelReasonCode;
      ownerApp.updatedBy = staffUserId;
      await ownerApp.save({ session });
      applicationCancelled = true;

      await cancelOpenAppointmentsForApplicationInSession(
        ownerApp._id,
        staffUserId,
        cancelReasonCode,
        session
      );

      await Payment.updateMany(
        { applicationId: ownerApp._id, status: PAYMENT_STATUS.PENDING },
        { $set: { status: PAYMENT_STATUS.CANCELLED, updatedBy: staffUserId } },
        { session }
      );

      const openRetakeApps = await RetakeTestApplication.find({
        originalApplicationId: ownerApp._id,
        status: { $in: [APPLICATION_STATUS.PENDING_PAYMENT, APPLICATION_STATUS.IN_PROGRESS] },
      }).session(session);

      for (const retakeApp of openRetakeApps) {
        applyStatusTransition(
          retakeApp,
          APPLICATION_STATUS.CANCELLED,
          staffUserId,
          cancelReasonCode
        );
        retakeApp.cancellationReason = cancelReasonCode;
        retakeApp.updatedBy = staffUserId;
        await retakeApp.save({ session });
      }

      await recordActivity(
        {
          actorUserId: staffUserId,
          actorAccountType: ACCOUNT_TYPES.STAFF,
          action: 'application.cancelled',
          entityType: 'Application',
          entityId: ownerApp._id,
          summary: {
            ar: `إلغاء الطلب #${ownerApp.applicationNumber} تلقائياً بسبب التغيب عن الاختبارات 3 مرات`,
            en: `Auto-cancelled application #${ownerApp.applicationNumber} after 3 exam absences`,
          },
          changes: {
            after: {
              status: APPLICATION_STATUS.CANCELLED,
              cancellationReason: cancelReasonCode,
              noShowCount,
            },
          },
          meta: auditMeta,
        },
        session
      );

      await notifyPersonCitizen(
        {
          personId: appt.personId,
          templateKey: 'appointment.no_show_cancelled',
          params: {
            appointmentNumber: appt.appointmentNumber,
            applicationNumber: ownerApp.applicationNumber,
            testTypeCode: testType?.code || '',
            noShowCount,
          },
          link: `/portal/applications/${ownerApp._id}`,
        },
        session
      );
    } else {
      await notifyPersonCitizen(
        {
          personId: appt.personId,
          templateKey: noShowCount === 1 ? 'appointment.no_show_first' : 'appointment.no_show_second',
          params: {
            appointmentNumber: appt.appointmentNumber,
            applicationNumber: ownerApp?.applicationNumber || '',
            testTypeCode: testType?.code || '',
            noShowCount,
          },
          link: `/portal/applications/${appt.applicationId}`,
        },
        session
      );

      if (ownerApp) {
        await autoAssignForApplicationCurrentStepInSession(
          ownerApp,
          staffUserId,
          auditMeta,
          session,
          { excludeSlotId: appt.slotId }
        );
      }
    }

    return {
      ...formatAppointmentResponse(appt, true),
      noShowCount,
      applicationCancelled,
    };
  });
}

async function createAutoAssignedAppointmentInSession(
  {
    application,
    testType,
    slot,
    pastTypeTestsCount,
    isFreeFirstNoShowRebook,
    activeRetakeApp = null,
    actorUserId,
    auditMeta,
  },
  session
) {
  const reservedSlot = await TestSlot.findOneAndUpdate(
    {
      _id: slot._id,
      isActive: true,
      allowCitizenBooking: false,
      $expr: { $lt: ['$bookedCount', '$capacity'] },
    },
    { $inc: { bookedCount: 1 } },
    { new: true, session }
  );

  if (!reservedSlot) {
    return null;
  }

  const appointmentNumber = await getNextSequence('appointment', session, 300001);
  const initialStatus = isFreeFirstNoShowRebook
    ? APPOINTMENT_STATUS.SCHEDULED
    : APPOINTMENT_STATUS.PENDING_PAYMENT;

  const [appointment] = await TestAppointment.create(
    [
      {
        appointmentNumber,
        applicationId: application._id,
        personId: application.applicantPersonId,
        testTypeId: testType._id,
        slotId: reservedSlot._id,
        appointmentDate: reservedSlot.startsAt,
        status: initialStatus,
        isOpen: true,
        isLocked: false,
        paidFeesPiasters: 0,
        paymentId: null,
        retakeApplicationId: activeRetakeApp ? activeRetakeApp._id : null,
        attemptNumber: pastTypeTestsCount + 1,
        holdExpiresAt: null,
        bookedByAccountType: ACCOUNT_TYPES.STAFF,
        createdBy: actorUserId,
        updatedBy: actorUserId,
      },
    ],
    { session }
  );

  await recordActivity(
    {
      actorUserId,
      actorAccountType: ACCOUNT_TYPES.STAFF,
      action: 'appointment.auto_assigned',
      entityType: 'TestAppointment',
      entityId: appointment._id,
      summary: {
        ar: `تخصيص موعد اختبار #${appointmentNumber} تلقائياً (${testType.title.ar})`,
        en: `Auto-assigned ${testType.title.en} appointment #${appointmentNumber}`,
      },
      changes: {
        after: {
          appointmentNumber,
          applicationNumber: application.applicationNumber,
          testTypeCode: testType.code,
          slotId: String(reservedSlot._id),
          status: initialStatus,
          isFreeNoShowRebook: isFreeFirstNoShowRebook,
        },
      },
      meta: auditMeta,
    },
    session
  );

  await notifyPersonCitizen(
    {
      personId: application.applicantPersonId,
      templateKey: 'appointment.booked',
      params: {
        appointmentNumber,
        testTypeCode: testType.code,
        appointmentDate: appointment.appointmentDate,
      },
      link: '/portal/appointments',
    },
    session
  );

  return appointment;
}

export async function autoAssignSlotToWaitingApplicantsInSession(
  slotDoc,
  actorUserId,
  auditMeta,
  session,
  { excludeApplicationIds = [] } = {}
) {
  if (
    !slotDoc ||
    !slotDoc.isActive ||
    slotDoc.allowCitizenBooking ||
    new Date(slotDoc.endsAt || slotDoc.startsAt).getTime() <= Date.now() ||
    slotDoc.bookedCount >= slotDoc.capacity
  ) {
    return [];
  }

  const testType = await TestType.findById(slotDoc.testTypeId).session(session).lean();
  if (!testType) return [];

  const candidateAppTypes = Object.values(APPLICATION_TYPE_CODES).filter((code) =>
    getRequiredTestCodesForApplication(code).includes(testType.code)
  );
  if (candidateAppTypes.length === 0) return [];

  const excludedSet = new Set(excludeApplicationIds.map(String));
  const candidateApps = await Application.find({
    status: APPLICATION_STATUS.IN_PROGRESS,
    type: { $in: candidateAppTypes },
  })
    .sort({ applicationDate: 1, createdAt: 1 })
    .session(session)
    .lean();

  if (candidateApps.length === 0) return [];

  const appIds = candidateApps.map((a) => a._id);
  const personIds = [...new Set(candidateApps.map((a) => String(a.applicantPersonId)))];

  const [allRequiredTypes, acceptedDocs, allTests, allAppts, activeRetakes] = await Promise.all([
    TestType.find({
      code: {
        $in: [TEST_TYPE_CODES.VISION, TEST_TYPE_CODES.WRITTEN, TEST_TYPE_CODES.PRACTICAL],
      },
    })
      .sort({ sequence: 1 })
      .session(session)
      .lean(),
    DocumentRecord.find({
      personId: { $in: personIds },
      status: DOCUMENT_STATUSES.ACCEPTED,
      type: { $in: [DOCUMENT_TYPES.NATIONAL_ID_COPY, DOCUMENT_TYPES.TRAINING_CERTIFICATE] },
    })
      .select('personId type')
      .session(session)
      .lean(),
    Test.find({ applicationId: { $in: appIds } })
      .sort({ conductedAt: 1, createdAt: 1 })
      .session(session)
      .lean(),
    TestAppointment.find({ applicationId: { $in: appIds } })
      .sort({ createdAt: -1 })
      .session(session)
      .lean(),
    RetakeTestApplication.find({
      originalApplicationId: { $in: appIds },
      testTypeId: testType._id,
      status: APPLICATION_STATUS.IN_PROGRESS,
    })
      .session(session)
      .lean(),
  ]);

  const docsByPerson = new Map();
  for (const doc of acceptedDocs) {
    const key = String(doc.personId);
    if (!docsByPerson.has(key)) docsByPerson.set(key, new Set());
    docsByPerson.get(key).add(doc.type);
  }

  const testsByApp = new Map();
  for (const t of allTests) {
    const key = String(t.applicationId);
    if (!testsByApp.has(key)) testsByApp.set(key, []);
    testsByApp.get(key).push(t);
  }

  const apptsByApp = new Map();
  for (const a of allAppts) {
    const key = String(a.applicationId);
    if (!apptsByApp.has(key)) apptsByApp.set(key, []);
    apptsByApp.get(key).push(a);
  }

  const retakeByApp = new Map(
    activeRetakes.map((r) => [String(r.originalApplicationId), r])
  );

  const testTypeByCode = new Map(allRequiredTypes.map((tt) => [tt.code, tt]));
  const assigned = [];
  let remainingSeats = slotDoc.capacity - slotDoc.bookedCount;
  const targetTypeIdStr = String(testType._id);

  for (const app of candidateApps) {
    if (remainingSeats <= 0) break;
    const appIdStr = String(app._id);
    if (excludedSet.has(appIdStr)) continue;

    if (app.type === APPLICATION_TYPE_CODES.NEW_LOCAL_LICENSE) {
      const personDocs = docsByPerson.get(String(app.applicantPersonId)) || new Set();
      if (
        !personDocs.has(DOCUMENT_TYPES.NATIONAL_ID_COPY) ||
        !personDocs.has(DOCUMENT_TYPES.TRAINING_CERTIFICATE)
      ) {
        continue;
      }
    }

    const appTests = testsByApp.get(appIdStr) || [];
    const requiredCodes = getRequiredTestCodesForApplication(app.type);
    let prerequisitesMet = true;
    for (const code of requiredCodes) {
      const reqType = testTypeByCode.get(code);
      if (!reqType || reqType.sequence >= testType.sequence) continue;
      const passed = appTests.some(
        (t) => String(t.testTypeId) === String(reqType._id) && t.result === TEST_RESULTS.PASS
      );
      if (!passed) {
        prerequisitesMet = false;
        break;
      }
    }
    if (!prerequisitesMet) continue;

    const typeTests = appTests.filter((t) => String(t.testTypeId) === targetTypeIdStr);
    const latestTest = typeTests.length > 0 ? typeTests[typeTests.length - 1] : null;
    if (latestTest?.result === TEST_RESULTS.PASS) continue;

    const appAppts = apptsByApp.get(appIdStr) || [];
    const typeAppts = appAppts.filter((a) => String(a.testTypeId) === targetTypeIdStr);
    if (typeAppts.some((a) => a.isOpen === true)) continue;

    const activeRetakeApp = retakeByApp.get(appIdStr) || null;
    if (latestTest?.result === TEST_RESULTS.FAIL && !activeRetakeApp) continue;

    const typeNoShowCount = typeAppts.filter(
      (a) => a.status === APPOINTMENT_STATUS.NO_SHOW
    ).length;
    if (typeNoShowCount >= MAX_APPLICATION_NO_SHOWS) continue;

    const latestMeaningful = typeAppts.find(
      (a) => a.status === APPOINTMENT_STATUS.NO_SHOW || a.status === APPOINTMENT_STATUS.COMPLETED
    );
    const isFreeFirstNoShowRebook =
      latestMeaningful?.status === APPOINTMENT_STATUS.NO_SHOW && typeNoShowCount === 1;

    const created = await createAutoAssignedAppointmentInSession(
      {
        application: app,
        testType,
        slot: slotDoc,
        pastTypeTestsCount: typeTests.length,
        isFreeFirstNoShowRebook,
        activeRetakeApp,
        actorUserId,
        auditMeta,
      },
      session
    );

    if (!created) break;
    assigned.push(created);
    remainingSeats -= 1;
  }

  return assigned;
}

export async function autoAssignForApplicationCurrentStepInSession(
  application,
  actorUserId,
  auditMeta,
  session,
  { excludeSlotId = null } = {}
) {
  if (!application || application.status !== APPLICATION_STATUS.IN_PROGRESS) {
    return null;
  }

  if (application.type === APPLICATION_TYPE_CODES.NEW_LOCAL_LICENSE) {
    const acceptedDocs = await DocumentRecord.find({
      personId: application.applicantPersonId,
      status: DOCUMENT_STATUSES.ACCEPTED,
      type: { $in: [DOCUMENT_TYPES.NATIONAL_ID_COPY, DOCUMENT_TYPES.TRAINING_CERTIFICATE] },
    })
      .select('type')
      .session(session)
      .lean();
    const acceptedSet = new Set(acceptedDocs.map((d) => d.type));
    if (
      !acceptedSet.has(DOCUMENT_TYPES.NATIONAL_ID_COPY) ||
      !acceptedSet.has(DOCUMENT_TYPES.TRAINING_CERTIFICATE)
    ) {
      return null;
    }
  }

  const progress = await computeApplicationTestProgress(application, session);
  const activeStep = progress.requiredTests.find(
    (step) => step.status === 'pending_booking' || step.status === 'no_show_rebook'
  );
  if (!activeStep) return null;

  const slotQuery = {
    testTypeId: activeStep.testType.id,
    isActive: true,
    allowCitizenBooking: false,
    endsAt: { $gt: new Date() },
    $expr: { $lt: ['$bookedCount', '$capacity'] },
  };
  if (excludeSlotId) {
    slotQuery._id = { $ne: excludeSlotId };
  }

  const slot = await TestSlot.findOne(slotQuery).sort({ startsAt: 1 }).session(session);
  if (!slot) return null;

  const [testType, activeRetakeApp] = await Promise.all([
    TestType.findById(activeStep.testType.id).session(session).lean(),
    RetakeTestApplication.findOne({
      originalApplicationId: application._id,
      testTypeId: activeStep.testType.id,
      status: APPLICATION_STATUS.IN_PROGRESS,
    })
      .session(session)
      .lean(),
  ]);

  if (!testType) return null;

  const isFreeFirstNoShowRebook =
    activeStep.status === 'no_show_rebook' && !activeStep.rebookRequiresFee;

  return createAutoAssignedAppointmentInSession(
    {
      application,
      testType,
      slot,
      pastTypeTestsCount: activeStep.attemptsCount || 0,
      isFreeFirstNoShowRebook,
      activeRetakeApp,
      actorUserId,
      auditMeta,
    },
    session
  );
}

export async function autoAssignForPersonInProgressApplicationsInSession(
  personId,
  actorUserId,
  auditMeta,
  session
) {
  const apps = await Application.find({
    applicantPersonId: personId,
    status: APPLICATION_STATUS.IN_PROGRESS,
  })
    .sort({ applicationDate: 1, createdAt: 1 })
    .session(session);

  for (const app of apps) {
    await autoAssignForApplicationCurrentStepInSession(app, actorUserId, auditMeta, session);
  }
}
