import { License } from '../modules/licensing/license.model.js';
import { notifyPersonCitizen } from '../modules/notifications/notifications.service.js';
import { getNow } from '../shared/utils/cairoClock.js';

export async function runNotifyExpiringLicensesJob() {
  const now = getNow();
  const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const expiringLicenses = await License.find({
    isActive: true,
    isDetained: false,
    expiryAlertSentAt: null,
    expirationDate: { $gt: now, $lte: in30Days },
  })
    .select('_id personId licenseNumber expirationDate')
    .limit(100)
    .lean();

  let alertedCount = 0;

  for (const lic of expiringLicenses) {
    const daysRemaining = Math.max(
      1,
      Math.ceil((new Date(lic.expirationDate).getTime() - now.getTime()) / (24 * 60 * 60 * 1000))
    );

    await notifyPersonCitizen({
      personId: lic.personId,
      templateKey: 'license.expiring_soon',
      params: {
        licenseNumber: lic.licenseNumber,
        expirationDate: lic.expirationDate,
        daysRemaining,
      },
      link: '/portal/licenses',
    });

    await License.updateOne(
      { _id: lic._id, expiryAlertSentAt: null },
      { $set: { expiryAlertSentAt: now } }
    );
    alertedCount += 1;
  }

  return { alertedCount };
}
