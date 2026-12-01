import {
  APPLICATION_STATUS,
  APPOINTMENT_STATUS,
  PAYMENT_STATUS,
} from '../config/constants.js';
import { Application } from '../modules/applications/application.model.js';
import { applyStatusTransition, isFinalStatus } from '../modules/applications/statusMachine.js';
import { recordActivity } from '../modules/audit/audit.service.js';
import { notifyPersonCitizen } from '../modules/notifications/notifications.service.js';
import { Payment } from '../modules/payments/payment.model.js';
import { TestAppointment } from '../modules/testing/testAppointment.model.js';
import { TestSlot } from '../modules/testing/testSlot.model.js';
import { withTransaction } from '../shared/database/transaction.js';
import { getNow } from '../shared/utils/cairoClock.js';

export async function runExpireAppointmentHoldsJob() {
  const now = getNow();
  const expiredHolds = await TestAppointment.find({
    status: APPOINTMENT_STATUS.PENDING_PAYMENT,
    holdExpiresAt: { $ne: null, $lte: now },
  })
    .select('_id')
    .limit(100)
    .lean();

  let expiredCount = 0;

  for (const row of expiredHolds) {
    await withTransaction(async (session) => {
      const appt = await TestAppointment.findOne({
        _id: row._id,
        status: APPOINTMENT_STATUS.PENDING_PAYMENT,
      }).session(session);
      if (!appt) return;

      appt.status = APPOINTMENT_STATUS.EXPIRED;
      appt.isOpen = undefined;
      appt.cancellation = {
        by: null,
        at: now,
        reason: 'Payment hold window expired',
      };
      await appt.save({ session });

      if (appt.slotId) {
        await TestSlot.updateOne(
          { _id: appt.slotId, bookedCount: { $gt: 0 } },
          { $inc: { bookedCount: -1 } },
          { session }
        );
      }

      if (appt.paymentId) {
        const pay = await Payment.findOne({
          _id: appt.paymentId,
          status: PAYMENT_STATUS.PENDING,
        }).session(session);

        if (pay) {
          pay.status = PAYMENT_STATUS.EXPIRED;
          await pay.save({ session });

          await notifyPersonCitizen(
            {
              personId: pay.payerPersonId,
              templateKey: 'payment.expired',
              params: { paymentNumber: pay.paymentNumber },
              link: `/portal/payments/${pay._id}/checkout`,
            },
            session
          );
        }
      }

      if (appt.retakeApplicationId) {
        const retakeApp = await Application.findById(appt.retakeApplicationId).session(session);
        if (retakeApp && !isFinalStatus(retakeApp.status)) {
          applyStatusTransition(
            retakeApp,
            APPLICATION_STATUS.CANCELLED,
            null,
            'Appointment hold expired'
          );
          retakeApp.cancellationReason = 'Appointment hold expired';
          await retakeApp.save({ session });
        }
      }

      await recordActivity(
        {
          actorUserId: null,
          actorAccountType: 'system',
          action: 'job.appointment_hold_expired',
          entityType: 'TestAppointment',
          entityId: appt._id,
          summary: {
            ar: `انتهاء مهلة حجز الموعد #${appt.appointmentNumber} تلقائياً`,
            en: `Automatically expired unpaid hold for appointment #${appt.appointmentNumber}`,
          },
        },
        session
      );

      await notifyPersonCitizen(
        {
          personId: appt.personId,
          templateKey: 'appointment.cancelled',
          params: {
            appointmentNumber: appt.appointmentNumber,
            reason: 'Payment hold expired',
          },
          link: '/portal/appointments',
        },
        session
      );

      expiredCount += 1;
    });
  }

  return { expiredCount };
}
