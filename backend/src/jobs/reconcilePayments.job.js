import {
  APPLICATION_STATUS,
  APPOINTMENT_STATUS,
  PAYMENT_PURPOSES,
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

export async function runReconcilePaymentsJob() {
  const now = getNow();
  const expiredPayments = await Payment.find({
    status: PAYMENT_STATUS.PENDING,
    expiresAt: { $ne: null, $lte: now },
  })
    .select('_id')
    .limit(100)
    .lean();

  let reconciledCount = 0;

  for (const row of expiredPayments) {
    await withTransaction(async (session) => {
      const payment = await Payment.findOne({
        _id: row._id,
        status: PAYMENT_STATUS.PENDING,
      }).session(session);
      if (!payment) return;

      payment.status = PAYMENT_STATUS.EXPIRED;
      await payment.save({ session });

      for (const item of payment.items || []) {
        if (
          item.purpose === PAYMENT_PURPOSES.TEST_FEE &&
          item.target?.kind === 'testAppointment'
        ) {
          const appt = await TestAppointment.findOne({
            _id: item.target.id,
            status: APPOINTMENT_STATUS.PENDING_PAYMENT,
          }).session(session);
          if (appt) {
            appt.status = APPOINTMENT_STATUS.EXPIRED;
            appt.isOpen = undefined;
            appt.cancellation = { by: null, at: now, reason: 'Payment window expired' };
            await appt.save({ session });

            if (appt.slotId) {
              await TestSlot.updateOne(
                { _id: appt.slotId, bookedCount: { $gt: 0 } },
                { $inc: { bookedCount: -1 } },
                { session }
              );
            }

            if (appt.retakeApplicationId) {
              const retakeApp = await Application.findById(appt.retakeApplicationId).session(session);
              if (retakeApp && !isFinalStatus(retakeApp.status)) {
                applyStatusTransition(
                  retakeApp,
                  APPLICATION_STATUS.CANCELLED,
                  null,
                  'Payment window expired'
                );
                retakeApp.cancellationReason = 'Payment window expired';
                await retakeApp.save({ session });
              }
            }
          }
        }
      }

      await recordActivity(
        {
          actorUserId: null,
          actorAccountType: 'system',
          action: 'job.payment_reconciled_expired',
          entityType: 'Payment',
          entityId: payment._id,
          summary: {
            ar: `تسوية وإغلاق إيصال الدفع المنتهي #${payment.paymentNumber}`,
            en: `Reconciled expired pending payment #${payment.paymentNumber}`,
          },
        },
        session
      );

      await notifyPersonCitizen(
        {
          personId: payment.payerPersonId,
          templateKey: 'payment.expired',
          params: { paymentNumber: payment.paymentNumber },
          link: `/portal/payments/${payment._id}/checkout`,
        },
        session
      );

      reconciledCount += 1;
    });
  }

  return { reconciledCount };
}
