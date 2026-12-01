import {
  APPLICATION_STATUS,
  APPLICATION_TYPE_CODES,
  APPOINTMENT_STATUS,
  PAYMENT_STATUS,
  TEST_RESULTS,
  TEST_TYPE_CODES,
} from '../../config/constants.js';
import { Payment } from '../payments/payment.model.js';
import { Setting } from '../reference/setting.model.js';
import { TestType } from '../reference/testType.model.js';
import { Application, RetakeTestApplication } from '../applications/application.model.js';
import { applyStatusTransition, isFinalStatus } from '../applications/statusMachine.js';
import { Test } from './test.model.js';
import { TestAppointment } from './testAppointment.model.js';
import { TestSlot } from './testSlot.model.js';

export const MAX_APPLICATION_NO_SHOWS = 3;

export function getRequiredTestCodesForApplication(applicationTypeCode) {
  if (applicationTypeCode === APPLICATION_TYPE_CODES.NEW_LOCAL_LICENSE) {
    return [TEST_TYPE_CODES.VISION, TEST_TYPE_CODES.WRITTEN, TEST_TYPE_CODES.PRACTICAL];
  }
  if (applicationTypeCode === APPLICATION_TYPE_CODES.RENEW_LICENSE) {
    return [TEST_TYPE_CODES.VISION];
  }
  return [];
}

export function getEffectiveTestFeePiasters(testType, licenseClassId = null) {
  if (!testType) return 0;
  if (licenseClassId && Array.isArray(testType.feeOverrides)) {
    const override = testType.feeOverrides.find(
      (entry) => String(entry.licenseClassId) === String(licenseClassId)
    );
    if (override) {
      return override.feePiasters;
    }
  }
  return testType.feePiasters;
}

export async function getBookingSettings(session = null) {
  const keys = [
    'booking.holdMinutes',
    'booking.minLeadHours',
    'booking.maxDaysAhead',
    'booking.rescheduleCutoffHours',
    'booking.citizenSelfBookingTestTypes',
  ];
  const docs = await Setting.find({ key: { $in: keys } }).session(session).lean();
  const map = new Map(docs.map((d) => [d.key, d.value]));

  return {
    holdMinutes: Number(map.get('booking.holdMinutes') ?? 15),
    minLeadHours: Number(map.get('booking.minLeadHours') ?? 24),
    maxDaysAhead: Number(map.get('booking.maxDaysAhead') ?? 30),
    rescheduleCutoffHours: Number(map.get('booking.rescheduleCutoffHours') ?? 12),
    citizenSelfBookingTestTypes: Array.isArray(map.get('booking.citizenSelfBookingTestTypes'))
      ? map.get('booking.citizenSelfBookingTestTypes')
      : [TEST_TYPE_CODES.VISION, TEST_TYPE_CODES.WRITTEN],
  };
}

export async function computeApplicationTestProgress(application, session = null) {
  const requiredCodes = getRequiredTestCodesForApplication(application.type);
  if (requiredCodes.length === 0) {
    return {
      requiredTests: [],
      passedCount: 0,
      totalRequiredCount: 0,
      allPassed: true,
      noShowCount: 0,
      maxNoShowLimit: MAX_APPLICATION_NO_SHOWS,
    };
  }

  const [testTypes, tests, appointments, bookingSettings, activeRetakes] = await Promise.all([
    TestType.find({ code: { $in: requiredCodes } })
      .sort({ sequence: 1 })
      .session(session)
      .lean(),
    Test.find({ applicationId: application._id })
      .sort({ conductedAt: 1, createdAt: 1 })
      .session(session)
      .lean(),
    TestAppointment.find({ applicationId: application._id })
      .sort({ createdAt: -1 })
      .populate({ path: 'slotId', select: '_id location startsAt endsAt allowCitizenBooking' })
      .session(session)
      .lean(),
    getBookingSettings(session),
    RetakeTestApplication.find({
      originalApplicationId: application._id,
      status: APPLICATION_STATUS.IN_PROGRESS,
    })
      .session(session)
      .lean(),
  ]);

  const selfBookSet = new Set(bookingSettings.citizenSelfBookingTestTypes);
  let priorPassed = true;
  let passedCount = 0;

  const requiredTests = testTypes.map((tt) => {
    const typeIdStr = String(tt._id);
    const typeTests = tests.filter((t) => String(t.testTypeId) === typeIdStr);
    const latestTest = typeTests.length > 0 ? typeTests[typeTests.length - 1] : null;
    const typeAppointments = appointments.filter((a) => String(a.testTypeId) === typeIdStr);
    const typeNoShowCount = typeAppointments.filter(
      (a) => a.status === APPOINTMENT_STATUS.NO_SHOW
    ).length;
    const openAppointment = typeAppointments.find((a) => a.isOpen === true) || null;
    const latestMeaningfulAppt =
      typeAppointments.find(
        (a) => a.status === APPOINTMENT_STATUS.NO_SHOW || a.status === APPOINTMENT_STATUS.COMPLETED
      ) || null;
    const paidInProgressRetake =
      activeRetakes.find((r) => String(r.testTypeId) === typeIdStr) || null;

    const effectiveFeePiasters = getEffectiveTestFeePiasters(tt, application.licenseClassId);

    let status;
    if (latestTest?.result === TEST_RESULTS.PASS) {
      status = 'passed';
      passedCount += 1;
    } else if (!priorPassed) {
      status = 'locked';
    } else if (openAppointment) {
      status = openAppointment.status; // pending_payment | scheduled
    } else if (latestMeaningfulAppt?.status === APPOINTMENT_STATUS.NO_SHOW) {
      status = 'no_show_rebook';
    } else if (latestTest?.result === TEST_RESULTS.FAIL && !paidInProgressRetake) {
      status = 'failed_needs_retake';
    } else {
      status = 'pending_booking';
    }

    if (latestTest?.result !== TEST_RESULTS.PASS) {
      priorPassed = false;
    }

    const isNoShowRebook = status === 'no_show_rebook';
    const rebookRequiresFee = isNoShowRebook ? typeNoShowCount >= 2 : true;
    const rebookFeePiasters = isNoShowRebook
      ? rebookRequiresFee
        ? effectiveFeePiasters
        : 0
      : effectiveFeePiasters;

    return {
      testType: {
        id: typeIdStr,
        code: tt.code,
        sequence: tt.sequence,
        title: tt.title,
        description: tt.description,
        feePiasters: effectiveFeePiasters,
        requiresScore: Boolean(tt.requiresScore),
        passingScore: tt.passingScore ?? null,
      },
      status,
      canCitizenSelfBook: selfBookSet.has(tt.code),
      attemptsCount: typeTests.length,
      isNoShowRebook,
      noShowCount: status === 'passed' ? 0 : typeNoShowCount,
      rebookRequiresFee,
      rebookFeePiasters,
      latestTest: latestTest
        ? {
            id: String(latestTest._id),
            testNumber: latestTest.testNumber,
            result: latestTest.result,
            score: latestTest.score ?? null,
            notes: latestTest.notes || '',
            conductedAt: latestTest.conductedAt,
          }
        : null,
      openAppointment: openAppointment
        ? (() => {
            const slotObj =
              openAppointment.slotId && typeof openAppointment.slotId === 'object'
                ? openAppointment.slotId
                : null;
            const slotIdStr = slotObj
              ? String(slotObj._id)
              : openAppointment.slotId
              ? String(openAppointment.slotId)
              : null;
            return {
              id: String(openAppointment._id),
              appointmentNumber: openAppointment.appointmentNumber,
              appointmentDate: openAppointment.appointmentDate,
              status: openAppointment.status,
              slotId: slotIdStr,
              slot: slotObj
                ? {
                    id: String(slotObj._id),
                    location: slotObj.location,
                    startsAt: slotObj.startsAt,
                    endsAt: slotObj.endsAt,
                    allowCitizenBooking: Boolean(slotObj.allowCitizenBooking),
                  }
                : null,
              paymentId: openAppointment.paymentId ? String(openAppointment.paymentId) : null,
              isCashAtUnit:
                openAppointment.status === APPOINTMENT_STATUS.PENDING_PAYMENT &&
                !openAppointment.paymentId,
              retakeApplicationId: openAppointment.retakeApplicationId
                ? String(openAppointment.retakeApplicationId)
                : null,
              attemptNumber: openAppointment.attemptNumber,
              holdExpiresAt: openAppointment.holdExpiresAt || null,
              bookedByAccountType: openAppointment.bookedByAccountType,
              isLocked: Boolean(openAppointment.isLocked),
            };
          })()
        : null,
    };
  });

  const activeStep = requiredTests.find(
    (step) => step.status !== 'passed' && step.status !== 'locked'
  );
  const activeNoShowCount = activeStep ? activeStep.noShowCount : 0;

  return {
    requiredTests,
    passedCount,
    totalRequiredCount: requiredTests.length,
    allPassed: passedCount === requiredTests.length && requiredTests.length > 0,
    noShowCount: activeNoShowCount,
    activeNoShowCount,
    maxNoShowLimit: MAX_APPLICATION_NO_SHOWS,
  };
}

/**
 * Cancels all open appointments (and releases slot capacity & open linked retake apps)
 * when an owner application is rejected or cancelled (T4).
 */
export async function cancelOpenAppointmentsForApplicationInSession(
  applicationId,
  actorUserId,
  reason,
  session
) {
  const openAppointments = await TestAppointment.find({
    applicationId,
    isOpen: true,
  }).session(session);

  for (const appt of openAppointments) {
    if (appt.slotId) {
      await TestSlot.updateOne(
        { _id: appt.slotId, bookedCount: { $gt: 0 } },
        { $inc: { bookedCount: -1 } },
        { session }
      );
    }

    appt.status = APPOINTMENT_STATUS.CANCELLED;
    appt.isOpen = undefined;
    appt.cancellation = {
      by: actorUserId,
      at: new Date(),
      reason: reason || 'Application closed',
    };
    appt.updatedBy = actorUserId;
    await appt.save({ session });

    if (appt.paymentId) {
      await Payment.updateOne(
        { _id: appt.paymentId, status: PAYMENT_STATUS.PENDING },
        { $set: { status: PAYMENT_STATUS.CANCELLED, updatedBy: actorUserId } },
        { session }
      );
    }

    if (appt.retakeApplicationId) {
      const retakeApp = await Application.findById(appt.retakeApplicationId).session(session);
      if (retakeApp && !isFinalStatus(retakeApp.status)) {
        applyStatusTransition(
          retakeApp,
          APPLICATION_STATUS.CANCELLED,
          actorUserId,
          reason || 'Parent application closed'
        );
        retakeApp.cancellationReason = reason || null;
        retakeApp.updatedBy = actorUserId;
        await retakeApp.save({ session });
      }
    }
  }

  return openAppointments.length;
}
