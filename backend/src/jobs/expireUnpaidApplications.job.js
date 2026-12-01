import { APPLICATION_STATUS, PAYMENT_STATUS } from '../config/constants.js';
import { Application } from '../modules/applications/application.model.js';
import { applyStatusTransition } from '../modules/applications/statusMachine.js';
import { recordActivity } from '../modules/audit/audit.service.js';
import { notifyPersonCitizen } from '../modules/notifications/notifications.service.js';
import { Payment } from '../modules/payments/payment.model.js';
import { Setting } from '../modules/reference/setting.model.js';
import { withTransaction } from '../shared/database/transaction.js';
import { getNow } from '../shared/utils/cairoClock.js';

export async function runExpireUnpaidApplicationsJob() {
  const settingDoc = await Setting.findOne({ key: 'applications.unpaidExpiryDays' }).lean();
  const expiryDays = Number(settingDoc?.value) > 0 ? Number(settingDoc.value) : 7;

  const now = getNow();
  const cutoff = new Date(now.getTime() - expiryDays * 24 * 60 * 60 * 1000);

  const staleApps = await Application.find({
    status: APPLICATION_STATUS.PENDING_PAYMENT,
    applicationDate: { $lte: cutoff },
  })
    .select('_id')
    .limit(100)
    .lean();

  let cancelledCount = 0;

  for (const row of staleApps) {
    await withTransaction(async (session) => {
      const app = await Application.findOne({
        _id: row._id,
        status: APPLICATION_STATUS.PENDING_PAYMENT,
      }).session(session);
      if (!app) return;

      const reason = `Auto-cancelled after ${expiryDays} days without payment`;
      applyStatusTransition(app, APPLICATION_STATUS.CANCELLED, null, reason);
      app.cancellationReason = reason;
      await app.save({ session });

      await Payment.updateMany(
        { applicationId: app._id, status: PAYMENT_STATUS.PENDING },
        { $set: { status: PAYMENT_STATUS.EXPIRED } },
        { session }
      );

      await recordActivity(
        {
          actorUserId: null,
          actorAccountType: 'system',
          action: 'job.unpaid_application_expired',
          entityType: 'Application',
          entityId: app._id,
          summary: {
            ar: `إلغاء الطلب غير المسدد #${app.applicationNumber} تلقائياً`,
            en: `Auto-cancelled unpaid application #${app.applicationNumber}`,
          },
          changes: { reason, expiryDays },
        },
        session
      );

      await notifyPersonCitizen(
        {
          personId: app.applicantPersonId,
          templateKey: 'application.status_changed',
          params: {
            applicationNumber: app.applicationNumber,
            status: app.status,
            serviceCode: app.type,
            reason,
          },
          link: `/portal/applications/${app._id}`,
        },
        session
      );

      cancelledCount += 1;
    });
  }

  return { cancelledCount };
}
