import { APPOINTMENT_STATUS } from '../config/constants.js';
import { notifyPersonCitizen } from '../modules/notifications/notifications.service.js';
import { TestAppointment } from '../modules/testing/testAppointment.model.js';
import { getNow } from '../shared/utils/cairoClock.js';

export async function runSendAppointmentRemindersJob() {
  const now = getNow();
  const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const upcoming = await TestAppointment.find({
    status: APPOINTMENT_STATUS.SCHEDULED,
    reminderSentAt: null,
    appointmentDate: { $gt: now, $lte: in24Hours },
  })
    .populate({ path: 'testTypeId', select: 'code' })
    .limit(100);

  let sentCount = 0;

  for (const appt of upcoming) {
    await notifyPersonCitizen({
      personId: appt.personId,
      templateKey: 'appointment.reminder',
      params: {
        appointmentNumber: appt.appointmentNumber,
        testTypeCode: appt.testTypeId?.code || 'TEST',
        appointmentDate: appt.appointmentDate,
      },
      link: '/portal/appointments',
    });

    await TestAppointment.updateOne(
      { _id: appt._id, reminderSentAt: null },
      { $set: { reminderSentAt: now } }
    );
    sentCount += 1;
  }

  return { sentCount };
}
