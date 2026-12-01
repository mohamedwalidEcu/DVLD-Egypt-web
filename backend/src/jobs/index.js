import cron from 'node-cron';
import { CAIRO_TIMEZONE } from '../config/constants.js';
import { logger } from '../config/logger.js';
import { runExpireAppointmentHoldsJob } from './expireAppointmentHolds.job.js';
import { runExpireUnpaidApplicationsJob } from './expireUnpaidApplications.job.js';
import { runWithJobLock } from './jobLock.model.js';
import { runNotifyExpiringLicensesJob } from './notifyExpiringLicenses.job.js';
import { runReconcilePaymentsJob } from './reconcilePayments.job.js';
import { runSendAppointmentRemindersJob } from './sendAppointmentReminders.job.js';

const scheduledTasks = [];

function scheduleLockedJob(expression, jobName, ttlMs, handler) {
  const task = cron.schedule(
    expression,
    async () => {
      try {
        const result = await runWithJobLock(jobName, ttlMs, handler);
        if (!result?.skipped) {
          logger.info({ jobName, result }, 'Background job completed');
        }
      } catch (err) {
        logger.error({ err, jobName }, 'Background job failed');
      }
    },
    { timezone: CAIRO_TIMEZONE }
  );

  scheduledTasks.push(task);
  return task;
}

export function startBackgroundJobs() {
  if (scheduledTasks.length > 0) return scheduledTasks;

  // Every minute: expire unpaid appointment slot holds
  scheduleLockedJob('* * * * *', 'expireAppointmentHolds', 55_000, runExpireAppointmentHoldsJob);

  // Every 5 minutes: reconcile stale pending online payments
  scheduleLockedJob('*/5 * * * *', 'reconcilePayments', 240_000, runReconcilePaymentsJob);

  // Every hour at minute 5: send 24h appointment reminders
  scheduleLockedJob('5 * * * *', 'sendAppointmentReminders', 300_000, runSendAppointmentRemindersJob);

  // Daily at 02:00 Cairo time: cancel stale unpaid applications
  scheduleLockedJob('0 2 * * *', 'expireUnpaidApplications', 600_000, runExpireUnpaidApplicationsJob);

  // Daily at 08:00 Cairo time: notify citizens whose licenses expire within 30 days
  scheduleLockedJob('0 8 * * *', 'notifyExpiringLicenses', 600_000, runNotifyExpiringLicensesJob);

  logger.info({ count: scheduledTasks.length, timezone: CAIRO_TIMEZONE }, 'Scheduled background cron jobs');
  return scheduledTasks;
}

export function stopBackgroundJobs() {
  for (const task of scheduledTasks) {
    task.stop();
  }
  scheduledTasks.length = 0;
}
