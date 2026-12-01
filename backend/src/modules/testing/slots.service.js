import { ACCOUNT_TYPES } from '../../config/constants.js';
import { withTransaction } from '../../shared/database/transaction.js';
import { AppError } from '../../shared/errors/AppError.js';
import { ERROR_CODES } from '../../shared/errors/errorCodes.js';
import { recordActivity } from '../audit/audit.service.js';
import { TestType } from '../reference/testType.model.js';
import { autoAssignSlotToWaitingApplicantsInSession } from './appointments.service.js';
import { TestAppointment } from './testAppointment.model.js';
import { TestSlot } from './testSlot.model.js';
import { getBookingSettings } from './testing.helpers.js';

export function formatSlotResponse(slot) {
  if (!slot) return null;
  const tt = slot.testTypeId && typeof slot.testTypeId === 'object' ? slot.testTypeId : null;
  const remainingCapacity = Math.max(0, (slot.capacity || 0) - (slot.bookedCount || 0));

  return {
    id: String(slot._id),
    testTypeId: tt ? String(tt._id) : String(slot.testTypeId),
    testType: tt
      ? {
          id: String(tt._id),
          code: tt.code,
          sequence: tt.sequence,
          title: tt.title,
        }
      : null,
    startsAt: slot.startsAt,
    endsAt: slot.endsAt,
    location: slot.location,
    capacity: slot.capacity,
    bookedCount: slot.bookedCount,
    remainingCapacity,
    isActive: Boolean(slot.isActive),
    allowCitizenBooking: Boolean(slot.allowCitizenBooking),
    createdAt: slot.createdAt,
  };
}

export async function listStaffSlots({
  testTypeId = null,
  testTypeCode = null,
  from = null,
  to = null,
  activeOnly = false,
  page = 1,
  limit = 50,
}) {
  const filter = {};
  if (testTypeId) {
    filter.testTypeId = testTypeId;
  } else if (testTypeCode) {
    const tt = await TestType.findOne({ code: testTypeCode }).lean();
    if (!tt) return { items: [], total: 0 };
    filter.testTypeId = tt._id;
  }

  if (from || to) {
    filter.startsAt = {};
    if (from) filter.startsAt.$gte = new Date(from);
    if (to) filter.startsAt.$lte = new Date(to);
  }
  if (activeOnly) {
    filter.isActive = true;
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    TestSlot.find(filter)
      .sort({ startsAt: 1 })
      .skip(skip)
      .limit(limit)
      .populate({ path: 'testTypeId', select: '_id code sequence title' })
      .lean(),
    TestSlot.countDocuments(filter),
  ]);

  return {
    items: items.map(formatSlotResponse),
    total,
  };
}

export async function listAvailableCitizenSlots({
  testTypeId = null,
  testTypeCode = null,
  excludeSlotId = null,
}) {
  const bookingSettings = await getBookingSettings();
  const selfBookCodes = new Set(bookingSettings.citizenSelfBookingTestTypes);

  let targetTestType = null;
  if (testTypeId) {
    targetTestType = await TestType.findById(testTypeId).lean();
  } else if (testTypeCode) {
    targetTestType = await TestType.findOne({ code: testTypeCode }).lean();
  }

  if (targetTestType && !selfBookCodes.has(targetTestType.code)) {
    return {
      selfBookingAllowed: false,
      slots: [],
    };
  }

  const allowedTestTypes = targetTestType
    ? [targetTestType]
    : await TestType.find({ code: { $in: [...selfBookCodes] } }).lean();

  if (allowedTestTypes.length === 0) {
    return { selfBookingAllowed: false, slots: [] };
  }

  const now = Date.now();
  const leadMs = Math.max(0, Number(bookingSettings.minLeadHours || 0)) * 60 * 60 * 1000;
  const minStartsAt = new Date(now + leadMs);
  const maxStartsAt = new Date(now + bookingSettings.maxDaysAhead * 24 * 60 * 60 * 1000);

  const slotFilter = {
    testTypeId: { $in: allowedTestTypes.map((t) => t._id) },
    isActive: true,
    allowCitizenBooking: true,
    endsAt: { $gt: new Date(now) },
    startsAt: leadMs === 0 ? { $lte: maxStartsAt } : { $gte: minStartsAt, $lte: maxStartsAt },
    $expr: { $lt: ['$bookedCount', '$capacity'] },
  };
  if (excludeSlotId) {
    slotFilter._id = { $ne: excludeSlotId };
  }

  const slots = await TestSlot.find(slotFilter)
    .sort({ startsAt: 1 })
    .limit(100)
    .populate({ path: 'testTypeId', select: '_id code sequence title' })
    .lean();

  return {
    selfBookingAllowed: true,
    minLeadHours: bookingSettings.minLeadHours,
    slots: slots.map(formatSlotResponse),
  };
}

export async function createSlots(
  {
    testTypeId,
    startsAt,
    endsAt,
    location = 'Cairo Central Traffic Unit',
    capacity,
    allowCitizenBooking,
    repeatCount = 1,
    repeatIntervalDays = 1,
  },
  staffUserId,
  auditMeta
) {
  return withTransaction(async (session) => {
    const testType = await TestType.findById(testTypeId).session(session).lean();
    if (!testType) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Test type not found');
    }

    const baseStart = new Date(startsAt);
    const baseEnd = new Date(endsAt);
    if (baseEnd <= baseStart) {
      throw new AppError(
        400,
        ERROR_CODES.VALIDATION_ERROR,
        'Slot end time must be after start time'
      );
    }

    // Default citizen booking flag from active settings (D-06: Vision/Written true, Practical false)
    let resolvedAllowCitizen = allowCitizenBooking;
    if (resolvedAllowCitizen === undefined) {
      const settings = await getBookingSettings(session);
      resolvedAllowCitizen = settings.citizenSelfBookingTestTypes.includes(testType.code);
    }

    const docsToInsert = [];
    for (let i = 0; i < repeatCount; i += 1) {
      const offsetMs = i * repeatIntervalDays * 24 * 60 * 60 * 1000;
      docsToInsert.push({
        testTypeId: testType._id,
        startsAt: new Date(baseStart.getTime() + offsetMs),
        endsAt: new Date(baseEnd.getTime() + offsetMs),
        location,
        capacity,
        bookedCount: 0,
        isActive: true,
        allowCitizenBooking: resolvedAllowCitizen,
        createdBy: staffUserId,
        updatedBy: staffUserId,
      });
    }

    const created = await TestSlot.create(docsToInsert, { session, ordered: true });

    for (const slot of created) {
      if (slot.isActive && !slot.allowCitizenBooking) {
        await autoAssignSlotToWaitingApplicantsInSession(
          slot,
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
        action: 'test_slot.created',
        entityType: 'TestSlot',
        entityId: created[0]._id,
        summary: {
          ar: `إنشاء ${created.length} فترة اختبار (${testType.title.ar})`,
          en: `Created ${created.length} test slot(s) for ${testType.title.en}`,
        },
        changes: {
          count: created.length,
          testTypeCode: testType.code,
          capacity,
        },
        meta: auditMeta,
      },
      session
    );

    const populated = await TestSlot.find({ _id: { $in: created.map((s) => s._id) } })
      .sort({ startsAt: 1 })
      .session(session)
      .populate({ path: 'testTypeId', select: '_id code sequence title' })
      .lean();

    return populated.map(formatSlotResponse);
  });
}

export async function updateSlot(slotId, patch, staffUserId, auditMeta) {
  return withTransaction(async (session) => {
    const slot = await TestSlot.findById(slotId).session(session);
    if (!slot) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Test slot not found');
    }

    const before = {
      capacity: slot.capacity,
      isActive: slot.isActive,
      allowCitizenBooking: slot.allowCitizenBooking,
      location: slot.location,
    };

    if (patch.capacity !== undefined) {
      if (patch.capacity < slot.bookedCount) {
        throw new AppError(
          422,
          ERROR_CODES.VALIDATION_ERROR,
          `Capacity cannot be reduced below current booked count (${slot.bookedCount})`
        );
      }
      slot.capacity = patch.capacity;
    }
    if (patch.isActive !== undefined) slot.isActive = patch.isActive;
    if (patch.allowCitizenBooking !== undefined) {
      slot.allowCitizenBooking = patch.allowCitizenBooking;
    }
    if (patch.location !== undefined) slot.location = patch.location;

    slot.updatedBy = staffUserId;
    await slot.save({ session });

    if (slot.isActive && !slot.allowCitizenBooking) {
      await autoAssignSlotToWaitingApplicantsInSession(slot, staffUserId, auditMeta, session);
    }

    await recordActivity(
      {
        actorUserId: staffUserId,
        actorAccountType: ACCOUNT_TYPES.STAFF,
        action: 'test_slot.updated',
        entityType: 'TestSlot',
        entityId: slot._id,
        summary: {
          ar: 'تحديث إعدادات فترة اختبار',
          en: 'Updated test slot configuration',
        },
        changes: {
          before,
          after: {
            capacity: slot.capacity,
            isActive: slot.isActive,
            allowCitizenBooking: slot.allowCitizenBooking,
            location: slot.location,
          },
        },
        meta: auditMeta,
      },
      session
    );

    const populated = await TestSlot.findById(slot._id)
      .session(session)
      .populate({ path: 'testTypeId', select: '_id code sequence title' })
      .lean();

    return formatSlotResponse(populated);
  });
}

export async function deleteSlot(slotId, staffUserId, auditMeta) {
  return withTransaction(async (session) => {
    const slot = await TestSlot.findById(slotId).session(session);
    if (!slot) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Test slot not found');
    }

    const activeBookings = await TestAppointment.countDocuments({
      slotId: slot._id,
      isOpen: true,
    }).session(session);

    if ((slot.bookedCount || 0) > 0 || activeBookings > 0) {
      throw new AppError(
        409,
        ERROR_CODES.SLOT_HAS_BOOKINGS,
        'Cannot delete a test slot with active bookings'
      );
    }

    await TestSlot.deleteOne({ _id: slot._id }).session(session);

    await recordActivity(
      {
        actorUserId: staffUserId,
        actorAccountType: ACCOUNT_TYPES.STAFF,
        action: 'test_slot.deleted',
        entityType: 'TestSlot',
        entityId: slot._id,
        summary: {
          ar: 'إلغاء وحذف فترة اختبار غير محجوزة',
          en: 'Deleted unbooked test slot',
        },
        changes: {
          before: {
            testTypeId: String(slot.testTypeId),
            startsAt: slot.startsAt,
            location: slot.location,
            capacity: slot.capacity,
          },
        },
        meta: auditMeta,
      },
      session
    );

    return { id: String(slot._id), deleted: true };
  });
}
