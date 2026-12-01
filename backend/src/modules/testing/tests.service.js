import {
  ACCOUNT_TYPES,
  APPLICATION_STATUS,
  APPLICATION_TYPE_CODES,
  APPOINTMENT_STATUS,
  PERMISSIONS,
  TEST_RESULTS,
} from '../../config/constants.js';
import { getNextSequence } from '../../shared/database/counters.model.js';
import { withTransaction } from '../../shared/database/transaction.js';
import { AppError } from '../../shared/errors/AppError.js';
import { ERROR_CODES } from '../../shared/errors/errorCodes.js';
import { getCairoDayRange } from '../../shared/utils/cairoClock.js';
import { Application } from '../applications/application.model.js';
import { applyStatusTransition, isFinalStatus } from '../applications/statusMachine.js';
import { recordActivity } from '../audit/audit.service.js';
import { notifyPersonCitizen } from '../notifications/notifications.service.js';
import { maskNationalId } from '../people/people.service.js';
import { TestType } from '../reference/testType.model.js';
import { autoAssignForApplicationCurrentStepInSession } from './appointments.service.js';
import { Test } from './test.model.js';
import { TestAppointment } from './testAppointment.model.js';
import { getRequiredTestCodesForApplication } from './testing.helpers.js';

export function formatTestResponse(testDoc) {
  if (!testDoc) return null;
  const tt = testDoc.testTypeId && typeof testDoc.testTypeId === 'object' ? testDoc.testTypeId : null;
  return {
    id: String(testDoc._id),
    testNumber: testDoc.testNumber,
    appointmentId: String(testDoc.appointmentId),
    applicationId: String(testDoc.applicationId),
    personId: String(testDoc.personId),
    testTypeId: tt ? String(tt._id) : String(testDoc.testTypeId),
    testType: tt
      ? { id: String(tt._id), code: tt.code, sequence: tt.sequence, title: tt.title }
      : null,
    result: testDoc.result,
    score: testDoc.score ?? null,
    notes: testDoc.notes || '',
    conductedAt: testDoc.conductedAt,
    correction: testDoc.correction?.at ? testDoc.correction : null,
  };
}

export async function lookupTestForRetake({ testNumber = null, id = null }) {
  const query = testNumber ? { testNumber: Number(testNumber) } : { _id: id };
  const testDoc = await Test.findOne(query)
    .populate({ path: 'testTypeId', select: '_id code sequence title feePiasters feeOverrides requiresScore passingScore' })
    .populate({ path: 'applicationId', select: '_id applicationNumber type status licenseClassId applicantPersonId' })
    .populate({ path: 'personId', select: '_id personNumber nationalId name phone' })
    .lean();

  if (!testDoc) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Test record not found');
  }

  return {
    ...formatTestResponse(testDoc),
    application: testDoc.applicationId
      ? {
          id: String(testDoc.applicationId._id),
          applicationNumber: testDoc.applicationId.applicationNumber,
          type: testDoc.applicationId.type,
          status: testDoc.applicationId.status,
          licenseClassId: testDoc.applicationId.licenseClassId
            ? String(testDoc.applicationId.licenseClassId)
            : null,
        }
      : null,
    person: testDoc.personId
      ? {
          id: String(testDoc.personId._id),
          personNumber: testDoc.personId.personNumber,
          fullName: [
            testDoc.personId.name?.first,
            testDoc.personId.name?.second,
            testDoc.personId.name?.third,
            testDoc.personId.name?.last,
          ]
            .filter(Boolean)
            .join(' '),
          nationalId: testDoc.personId.nationalId,
        }
      : null,
  };
}

export async function listExaminerQueue({
  date = null,
  testTypeId = null,
  testTypeCode = null,
  status = APPOINTMENT_STATUS.SCHEDULED,
  page = 1,
  limit = 50,
  permissionsSet = new Set(),
}) {
  const filter = { status };
  if (testTypeId) {
    filter.testTypeId = testTypeId;
  } else if (testTypeCode) {
    const tt = await TestType.findOne({ code: testTypeCode }).lean();
    if (!tt) return { items: [], total: 0 };
    filter.testTypeId = tt._id;
  }

  if (date) {
    const { start, end } = getCairoDayRange(date);
    filter.appointmentDate = { $gte: start, $lte: end };
  }

  const includeSensitive = permissionsSet.has(PERMISSIONS.PEOPLE_VIEW_SENSITIVE);
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    TestAppointment.find(filter)
      .sort({ appointmentDate: 1 })
      .skip(skip)
      .limit(limit)
      .populate({ path: 'testTypeId', select: '_id code sequence title requiresScore passingScore' })
      .populate({ path: 'personId', select: '_id personNumber nationalId name phone' })
      .populate({
        path: 'applicationId',
        select: '_id applicationNumber type status licenseClassId',
        populate: { path: 'licenseClassId', select: '_id code name' },
      })
      .populate({ path: 'slotId', select: '_id location startsAt endsAt' })
      .lean(),
    TestAppointment.countDocuments(filter),
  ]);

  const apptIds = items.map((a) => a._id);
  const recordedTests = apptIds.length
    ? await Test.find({ appointmentId: { $in: apptIds } }).lean()
    : [];
  const testByApptMap = new Map(recordedTests.map((t) => [String(t.appointmentId), t]));

  return {
    items: items.map((a) => {
      const p = a.personId && typeof a.personId === 'object' ? a.personId : null;
      const app = a.applicationId && typeof a.applicationId === 'object' ? a.applicationId : null;
      const tt = a.testTypeId && typeof a.testTypeId === 'object' ? a.testTypeId : null;
      const recorded = testByApptMap.get(String(a._id)) || null;

      return {
        id: String(a._id),
        appointmentNumber: a.appointmentNumber,
        appointmentDate: a.appointmentDate,
        status: a.status,
        isLocked: Boolean(a.isLocked),
        attemptNumber: a.attemptNumber,
        location: a.slotId?.location || 'Counter Appointment',
        testType: tt
          ? {
              id: String(tt._id),
              code: tt.code,
              sequence: tt.sequence,
              title: tt.title,
              requiresScore: Boolean(tt.requiresScore),
              passingScore: tt.passingScore ?? null,
            }
          : null,
        applicant: p
          ? {
              id: String(p._id),
              personNumber: p.personNumber,
              fullName: [p.name?.first, p.name?.second, p.name?.third, p.name?.last]
                .filter(Boolean)
                .join(' '),
              nationalId: includeSensitive ? p.nationalId : maskNationalId(p.nationalId),
            }
          : null,
        application: app
          ? {
              id: String(app._id),
              applicationNumber: app.applicationNumber,
              type: app.type,
              status: app.status,
              licenseClass: app.licenseClassId
                ? {
                    id: String(app.licenseClassId._id),
                    code: app.licenseClassId.code,
                    name: app.licenseClassId.name,
                  }
                : null,
            }
          : null,
        recordedTest: recorded ? formatTestResponse(recorded) : null,
      };
    }),
    total,
  };
}

async function advanceOwnerAppIfAllTestsPassed(ownerApp, actorUserId, auditMeta, session) {
  const requiredCodes = getRequiredTestCodesForApplication(ownerApp.type);
  if (requiredCodes.length === 0) return false;

  const requiredTypes = await TestType.find({ code: { $in: requiredCodes } })
    .session(session)
    .lean();
  const passedTests = await Test.find({
    applicationId: ownerApp._id,
    result: TEST_RESULTS.PASS,
  })
    .session(session)
    .lean();
  const passedTypeIds = new Set(passedTests.map((t) => String(t.testTypeId)));

  const allPassed = requiredTypes.every((tt) => passedTypeIds.has(String(tt._id)));
  if (allPassed && ownerApp.status === APPLICATION_STATUS.IN_PROGRESS) {
    applyStatusTransition(
      ownerApp,
      APPLICATION_STATUS.READY_FOR_ISSUANCE,
      actorUserId,
      'All required tests passed'
    );
    ownerApp.updatedBy = actorUserId;
    await ownerApp.save({ session });

    await recordActivity(
      {
        actorUserId,
        actorAccountType: ACCOUNT_TYPES.STAFF,
        action: 'application.ready_for_issuance',
        entityType: 'Application',
        entityId: ownerApp._id,
        summary: {
          ar: `اجتياز جميع الاختبارات للطلب #${ownerApp.applicationNumber} — جاهز للإصدار`,
          en: `Application #${ownerApp.applicationNumber} passed all tests and is ready for issuance`,
        },
        meta: auditMeta,
      },
      session
    );
    return true;
  }

  return false;
}

/**
 * T5: Records an official test result, locks the appointment, completes any linked retake application,
 * and advances the owner application to 'ready_for_issuance' when all required tests are passed.
 */
export async function recordTestResult(
  { appointmentId, result = null, score = null, notes = '' },
  { staffUserId, staffPersonId },
  auditMeta
) {
  return withTransaction(async (session) => {
    const appointment = await TestAppointment.findById(appointmentId).session(session);
    if (!appointment) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Test appointment not found');
    }

    if (String(appointment.personId) === String(staffPersonId)) {
      throw new AppError(
        403,
        ERROR_CODES.SELF_PROCESSING_FORBIDDEN,
        'Examiners cannot record results for their own appointments'
      );
    }

    if (appointment.isLocked || appointment.status !== APPOINTMENT_STATUS.SCHEDULED) {
      throw new AppError(
        409,
        ERROR_CODES.APPOINTMENT_LOCKED,
        'Only scheduled, unlocked appointments can be graded'
      );
    }

    // No recording before the appointment time arrives (§8.3)
    if (appointment.appointmentDate.getTime() > Date.now()) {
      throw new AppError(
        422,
        ERROR_CODES.APPOINTMENT_TIME_NOT_REACHED,
        'Test result cannot be recorded before the scheduled appointment time'
      );
    }

    const ownerApp = await Application.findById(appointment.applicationId).session(session);
    if (!ownerApp || isFinalStatus(ownerApp.status)) {
      throw new AppError(
        409,
        ERROR_CODES.INVALID_STATUS_TRANSITION,
        'Parent application is closed and cannot receive test results'
      );
    }

    const testType = await TestType.findById(appointment.testTypeId).session(session).lean();
    if (!testType) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Test type not found');
    }

    let resolvedResult = result;
    let resolvedScore = null;

    if (testType.requiresScore) {
      if (score === null || score === undefined || !Number.isInteger(score) || score < 0 || score > 100) {
        throw new AppError(
          400,
          ERROR_CODES.VALIDATION_ERROR,
          'An integer score between 0 and 100 is required for this test type'
        );
      }
      resolvedScore = score;
      const passingScore = testType.passingScore ?? 70;
      resolvedResult = score >= passingScore ? TEST_RESULTS.PASS : TEST_RESULTS.FAIL;
    } else if (!resolvedResult || !Object.values(TEST_RESULTS).includes(resolvedResult)) {
      throw new AppError(
        400,
        ERROR_CODES.VALIDATION_ERROR,
        'A valid result (pass or fail) is required'
      );
    }

    // Lock appointment permanently
    appointment.status = APPOINTMENT_STATUS.COMPLETED;
    appointment.isLocked = true;
    appointment.isOpen = undefined;
    appointment.updatedBy = staffUserId;
    await appointment.save({ session });

    const testNumber = await getNextSequence('test', session, 500001);
    const [createdTest] = await Test.create(
      [
        {
          testNumber,
          appointmentId: appointment._id,
          applicationId: appointment.applicationId,
          personId: appointment.personId,
          testTypeId: appointment.testTypeId,
          result: resolvedResult,
          score: resolvedScore,
          notes,
          conductedAt: new Date(),
          recordedBy: staffUserId,
          createdBy: staffUserId,
          updatedBy: staffUserId,
        },
      ],
      { session }
    );

    // Complete linked RETAKE_TEST application (both pass and fail conclude the retake application)
    if (appointment.retakeApplicationId) {
      const retakeApp = await Application.findById(appointment.retakeApplicationId).session(session);
      if (retakeApp && retakeApp.type === APPLICATION_TYPE_CODES.RETAKE_TEST && !isFinalStatus(retakeApp.status)) {
        applyStatusTransition(
          retakeApp,
          APPLICATION_STATUS.COMPLETED,
          staffUserId,
          `Retake test #${testNumber} recorded (${resolvedResult})`
        );
        retakeApp.updatedBy = staffUserId;
        await retakeApp.save({ session });
      }
    }

    let ownerAdvancedToReady = false;
    if (resolvedResult === TEST_RESULTS.PASS) {
      ownerAdvancedToReady = await advanceOwnerAppIfAllTestsPassed(
        ownerApp,
        staffUserId,
        auditMeta,
        session
      );
      if (!ownerAdvancedToReady) {
        await autoAssignForApplicationCurrentStepInSession(
          ownerApp,
          staffUserId,
          auditMeta,
          session
        );
      }
    }

    await recordActivity(
      {
        actorUserId: staffUserId,
        actorAccountType: ACCOUNT_TYPES.STAFF,
        action: 'test.recorded',
        entityType: 'Test',
        entityId: createdTest._id,
        summary: {
          ar: `تسجيل نتيجة اختبار #${testNumber} (${testType.title.ar}): ${resolvedResult === 'pass' ? 'ناجح' : 'راسب'}`,
          en: `Recorded ${testType.title.en} result #${testNumber}: ${resolvedResult}`,
        },
        changes: {
          after: {
            testNumber,
            testTypeCode: testType.code,
            result: resolvedResult,
            score: resolvedScore,
            applicationNumber: ownerApp.applicationNumber,
          },
        },
        meta: auditMeta,
      },
      session
    );

    await notifyPersonCitizen(
      {
        personId: appointment.personId,
        templateKey: 'test.result_recorded',
        params: {
          testNumber,
          testTypeCode: testType.code,
          result: resolvedResult,
          score: resolvedScore,
        },
        link: `/portal/applications/${ownerApp._id}`,
      },
      session
    );

    if (ownerAdvancedToReady) {
      await notifyPersonCitizen(
        {
          personId: ownerApp.applicantPersonId,
          templateKey: 'application.status_changed',
          params: {
            applicationNumber: ownerApp.applicationNumber,
            status: ownerApp.status,
            serviceCode: ownerApp.type,
          },
          link: `/portal/applications/${ownerApp._id}`,
        },
        session
      );
    }

    const populated = await Test.findById(createdTest._id)
      .session(session)
      .populate({ path: 'testTypeId', select: '_id code sequence title' })
      .lean();

    return {
      test: formatTestResponse(populated),
      ownerApplicationStatus: ownerApp.status,
      ownerAdvancedToReady,
    };
  });
}

export async function correctTestResult(
  testId,
  { result = null, score = null, notes = null, reason },
  { staffUserId, staffPersonId },
  auditMeta
) {
  return withTransaction(async (session) => {
    const testDoc = await Test.findById(testId).session(session);
    if (!testDoc) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Test record not found');
    }

    if (String(testDoc.personId) === String(staffPersonId)) {
      throw new AppError(
        403,
        ERROR_CODES.SELF_PROCESSING_FORBIDDEN,
        'Staff cannot correct their own test records'
      );
    }

    const ownerApp = await Application.findById(testDoc.applicationId).session(session);
    if (!ownerApp || ownerApp.status === APPLICATION_STATUS.COMPLETED) {
      throw new AppError(
        409,
        ERROR_CODES.INVALID_STATUS_TRANSITION,
        'Cannot correct a test after license issuance'
      );
    }

    const testType = await TestType.findById(testDoc.testTypeId).session(session).lean();
    const before = { result: testDoc.result, score: testDoc.score };

    let nextResult = result || testDoc.result;
    let nextScore = testDoc.score;

    if (testType.requiresScore) {
      if (score === null || score === undefined || !Number.isInteger(score) || score < 0 || score > 100) {
        throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Valid score 0..100 is required');
      }
      nextScore = score;
      nextResult = score >= (testType.passingScore ?? 70) ? TEST_RESULTS.PASS : TEST_RESULTS.FAIL;
    }

    testDoc.correction = {
      previousResult: before.result,
      previousScore: before.score,
      by: staffUserId,
      at: new Date(),
      reason,
    };
    testDoc.result = nextResult;
    testDoc.score = nextScore;
    if (notes !== null && notes !== undefined) {
      testDoc.notes = notes;
    }
    testDoc.updatedBy = staffUserId;
    await testDoc.save({ session });

    if (nextResult === TEST_RESULTS.PASS) {
      const advanced = await advanceOwnerAppIfAllTestsPassed(
        ownerApp,
        staffUserId,
        auditMeta,
        session
      );
      if (!advanced) {
        await autoAssignForApplicationCurrentStepInSession(
          ownerApp,
          staffUserId,
          auditMeta,
          session
        );
      }
    }

    await recordActivity(
      {
        actorUserId: staffUserId,
        actorAccountType: ACCOUNT_TYPES.STAFF,
        action: 'test.corrected',
        entityType: 'Test',
        entityId: testDoc._id,
        summary: {
          ar: `تصحيح نتيجة الاختبار #${testDoc.testNumber}`,
          en: `Corrected test result #${testDoc.testNumber}`,
        },
        changes: {
          before,
          after: { result: nextResult, score: nextScore, reason },
        },
        meta: auditMeta,
      },
      session
    );

    const populated = await Test.findById(testDoc._id)
      .session(session)
      .populate({ path: 'testTypeId', select: '_id code sequence title' })
      .lean();

    return formatTestResponse(populated);
  });
}
