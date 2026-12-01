import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { runExpireAppointmentHoldsJob } from '../../src/jobs/expireAppointmentHolds.job.js';
import { runExpireUnpaidApplicationsJob } from '../../src/jobs/expireUnpaidApplications.job.js';
import { runNotifyExpiringLicensesJob } from '../../src/jobs/notifyExpiringLicenses.job.js';
import { runReconcilePaymentsJob } from '../../src/jobs/reconcilePayments.job.js';
import { runSendAppointmentRemindersJob } from '../../src/jobs/sendAppointmentReminders.job.js';
import { Application } from '../../src/modules/applications/application.model.js';
import { DocumentRecord } from '../../src/modules/documents/document.model.js';
import { Driver } from '../../src/modules/licensing/driver.model.js';
import { License } from '../../src/modules/licensing/license.model.js';
import { Notification } from '../../src/modules/notifications/notification.model.js';
import { Payment } from '../../src/modules/payments/payment.model.js';
import { LicenseClass } from '../../src/modules/reference/licenseClass.model.js';
import { TestType } from '../../src/modules/reference/testType.model.js';
import { TestAppointment } from '../../src/modules/testing/testAppointment.model.js';
import { TestSlot } from '../../src/modules/testing/testSlot.model.js';
import { User } from '../../src/modules/users/user.model.js';
import { runAllSeeds } from '../../src/seeds/index.js';
import { getNextSequence } from '../../src/shared/database/counters.model.js';
import { resetClockProvider, setClockProvider } from '../../src/shared/utils/cairoClock.js';
import { startTestReplicaSet } from '../helpers/mongoReplicaTestHarness.js';

describe('Phase 7 Integration: Notifications, Dashboard, Audit Logs & Cron Jobs', () => {
  let replica;
  let app;
  let adminToken;
  let citizen1Token;
  let citizen2Token;
  let citizen1PersonId;
  let class3Id;
  let visionTestTypeId;

  beforeAll(async () => {
    replica = await startTestReplicaSet();
    await runAllSeeds();
    app = createApp();

    // Staff Admin login + change initial password
    const adminLogin = await request(app).post('/api/v1/auth/staff/login').send({
      username: 'admin',
      password: 'AdminChangeMe123!',
    });
    await request(app)
      .post('/api/v1/auth/password/change')
      .set('Authorization', `Bearer ${adminLogin.body.data.accessToken}`)
      .send({ currentPassword: 'AdminChangeMe123!', newPassword: 'DvldPhase7Vault#2026' });

    const adminRelogin = await request(app).post('/api/v1/auth/staff/login').send({
      username: 'admin',
      password: 'DvldPhase7Vault#2026',
    });
    adminToken = adminRelogin.body.data.accessToken;

    const c1Reg = await request(app).post('/api/v1/auth/citizen/register').send({
      nationalId: '30106150101215',
      name: { first: 'طارق', second: 'حسن', third: 'محمود', last: 'إبراهيم' },
      dateOfBirth: '2001-06-15',
      gender: 'male',
      phone: '01012345678',
      email: 'tarek.phase7@example.com',
      password: 'CitizenPass!2026',
      address: { governorateCode: '01', city: 'القاهرة', line: 'التحرير' },
    });
    expect(c1Reg.status).toBe(201);
    citizen1Token = c1Reg.body.data.accessToken;
    citizen1PersonId = c1Reg.body.data.user.person.id;

    const c2Reg = await request(app).post('/api/v1/auth/citizen/register').send({
      nationalId: '29805140101222',
      name: { first: 'ندى', second: 'كريم', third: 'سامي', last: 'علي' },
      dateOfBirth: '1998-05-14',
      gender: 'female',
      phone: '01198765432',
      email: 'nada.phase7@example.com',
      password: 'CitizenPass!2026',
      address: { governorateCode: '01', city: 'الجيزة', line: 'الهرم' },
    });
    expect(c2Reg.status).toBe(201);
    citizen2Token = c2Reg.body.data.accessToken;

    const lc3 = await LicenseClass.findOne({ code: 3 }).lean();
    class3Id = String(lc3._id);
    const vision = await TestType.findOne({ code: 'VISION' }).lean();
    visionTestTypeId = String(vision._id);
  }, 45000);

  afterEach(() => {
    resetClockProvider();
  });

  afterAll(async () => {
    if (replica) {
      await replica.stop();
    }
  });

  it('triggers notifications on payment & status change, enforces read isolation, and serves admin dashboard & masked audit logs', async () => {
    // 1. Citizen 1 submits a renewal-independent NEW_LOCAL_LICENSE app? Wait: NEW_LOCAL_LICENSE requires docs unless optional; let's check or upload or test payment directly or submit counter intake!
    // Counter intake bypasses citizen upload guard and creates immediate cash-paid submitted application + notification!
    const counterRes = await request(app)
      .post('/api/v1/applications')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', 'idem-p7-counter-1')
      .send({
        applicantPersonId: citizen1PersonId,
        type: 'NEW_LOCAL_LICENSE',
        licenseClassId: class3Id,
        collectCashNow: true,
      });
    expect(counterRes.status).toBe(201);
    const appId = counterRes.body.data.application.id;

    // 2. Citizen 1 checks notifications & unread-count & overview
    const unreadBefore = await request(app)
      .get('/api/v1/me/notifications/unread-count')
      .set('Authorization', `Bearer ${citizen1Token}`);
    expect(unreadBefore.status).toBe(200);
    expect(unreadBefore.body.data.unreadCount).toBeGreaterThanOrEqual(1);

    const overviewRes = await request(app)
      .get('/api/v1/me/overview')
      .set('Authorization', `Bearer ${citizen1Token}`);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.unreadNotificationsCount).toBeGreaterThanOrEqual(1);

    const listRes = await request(app)
      .get('/api/v1/me/notifications')
      .set('Authorization', `Bearer ${citizen1Token}`);
    expect(listRes.status).toBe(200);
    const notifId = listRes.body.data[0].id;

    // 3. Cross-tenant isolation: Citizen 2 cannot mark Citizen 1's notification read
    const crossRead = await request(app)
      .patch(`/api/v1/me/notifications/${notifId}/read`)
      .set('Authorization', `Bearer ${citizen2Token}`);
    expect(crossRead.status).toBe(404);

    // 4. Mark single read & read-all
    const markOne = await request(app)
      .patch(`/api/v1/me/notifications/${notifId}/read`)
      .set('Authorization', `Bearer ${citizen1Token}`);
    expect(markOne.status).toBe(200);
    expect(markOne.body.data.isRead).toBe(true);

    const markAll = await request(app)
      .post('/api/v1/me/notifications/read-all')
      .set('Authorization', `Bearer ${citizen1Token}`);
    expect(markAll.status).toBe(200);

    const unreadAfter = await request(app)
      .get('/api/v1/me/notifications/unread-count')
      .set('Authorization', `Bearer ${citizen1Token}`);
    expect(unreadAfter.body.data.unreadCount).toBe(0);

    // 5. RBAC: Citizen blocked from /dashboard/* and /audit-logs
    const citizenDash = await request(app)
      .get('/api/v1/dashboard/stats')
      .set('Authorization', `Bearer ${citizen1Token}`);
    expect(citizenDash.status).toBe(403);

    const citizenAudit = await request(app)
      .get('/api/v1/audit-logs')
      .set('Authorization', `Bearer ${citizen1Token}`);
    expect(citizenAudit.status).toBe(403);

    // 6. Staff Dashboard Stats & Queues
    const statsRes = await request(app)
      .get('/api/v1/dashboard/stats?days=30')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.kpis.newApplicationsToday).toBeGreaterThanOrEqual(1);
    expect(statsRes.body.data.kpis.todaysRevenuePiasters).toBeGreaterThanOrEqual(25000);
    expect(statsRes.body.data.charts.applicationsByType.length).toBeGreaterThanOrEqual(1);

    const queuesRes = await request(app)
      .get('/api/v1/dashboard/queues')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(queuesRes.status).toBe(200);
    expect(queuesRes.body.data.awaitingReview.some((item) => item.id === appId)).toBe(true);

    // 7. Audit Logs filter & single fetch
    const auditRes = await request(app)
      .get('/api/v1/audit-logs?action=application.submitted&entityType=Application')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.data.length).toBeGreaterThanOrEqual(1);

    const auditId = auditRes.body.data[0]._id;
    const singleAuditRes = await request(app)
      .get(`/api/v1/audit-logs/${auditId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(singleAuditRes.status).toBe(200);
    expect(singleAuditRes.body.data.action).toBe('application.submitted');

    // 8. Paid Application cannot be cancelled by citizen
    const paidCancelAttempt = await request(app)
      .post(`/api/v1/me/applications/${appId}/cancel`)
      .set('Authorization', `Bearer ${citizen1Token}`)
      .send({ reason: 'Changed my mind after paying' });
    expect(paidCancelAttempt.status).toBe(409);

    // 9. Approve app -> Staff/Citizen book slot -> Pay -> Verify same-slot reschedule blocked, excludeSlotId works, and paid appointment cancel blocked
    const approveRes = await request(app)
      .post(`/api/v1/applications/${appId}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(approveRes.status).toBe(200);

    await DocumentRecord.create([
      {
        personId: citizen1PersonId,
        type: 'national_id_copy',
        fileId: citizen1PersonId,
        status: 'accepted',
      },
      {
        personId: citizen1PersonId,
        type: 'training_certificate',
        fileId: citizen1PersonId,
        status: 'accepted',
      },
    ]);

    const futureStart1 = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const slotsCreate = await request(app)
      .post('/api/v1/test-slots')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        testTypeId: visionTestTypeId,
        startsAt: futureStart1.toISOString(),
        endsAt: new Date(futureStart1.getTime() + 60 * 60 * 1000).toISOString(),
        location: 'Cairo Central Traffic Unit',
        capacity: 5,
        allowCitizenBooking: true,
        repeatCount: 2,
        repeatIntervalDays: 1,
      });
    expect(slotsCreate.status).toBe(201);
    const slot1Id = slotsCreate.body.data[0].id;
    const slot2Id = slotsCreate.body.data[1].id;

    const bookRes = await request(app)
      .post('/api/v1/me/test-appointments')
      .set('Authorization', `Bearer ${citizen1Token}`)
      .set('Idempotency-Key', 'idem-p7-book-1')
      .send({ applicationId: appId, testTypeId: visionTestTypeId, slotId: slot1Id });
    expect(bookRes.status).toBe(201);
    const apptId = bookRes.body.data.appointment.id;
    const apptPayId = bookRes.body.data.paymentId;

    const simPayRes = await request(app)
      .post(`/api/v1/me/payments/${apptPayId}/simulate`)
      .set('Authorization', `Bearer ${citizen1Token}`)
      .send({ outcome: 'paid' });
    expect(simPayRes.status).toBe(200);

    const availExclRes = await request(app)
      .get(`/api/v1/me/available-slots?testTypeId=${visionTestTypeId}&excludeSlotId=${slot1Id}`)
      .set('Authorization', `Bearer ${citizen1Token}`);
    expect(availExclRes.status).toBe(200);
    expect(availExclRes.body.data.slots.some((s) => s.id === slot1Id)).toBe(false);
    expect(availExclRes.body.data.slots.some((s) => s.id === slot2Id)).toBe(true);

    const sameSlotReschedule = await request(app)
      .patch(`/api/v1/me/test-appointments/${apptId}/reschedule`)
      .set('Authorization', `Bearer ${citizen1Token}`)
      .send({ slotId: slot1Id });
    expect(sameSlotReschedule.status).toBe(422);

    const paidApptCancel = await request(app)
      .post(`/api/v1/me/test-appointments/${apptId}/cancel`)
      .set('Authorization', `Bearer ${citizen1Token}`)
      .send({ reason: 'Try cancel after paying' });
    expect(paidApptCancel.status).toBe(409);
  });

  it('executes all 5 cron jobs cleanly and idempotently with deterministic Cairo clock', async () => {
    const baseNow = new Date('2026-12-10T10:00:00Z');
    setClockProvider(() => baseNow);

    // Seed an overdue appointment hold + slot + pending payment
    const slotStarts = new Date(baseNow.getTime() + 48 * 60 * 60 * 1000);
    const slotEnds = new Date(slotStarts.getTime() + 60 * 60 * 1000);
    const slot = await TestSlot.create({
      testTypeId: visionTestTypeId,
      location: 'وحدة مرور مدينة نصر',
      startsAt: slotStarts,
      endsAt: slotEnds,
      capacity: 10,
      bookedCount: 1,
      isActive: true,
    });

    const appDoc = await Application.create({
      applicationNumber: await getNextSequence('application', null, 1001),
      applicationTypeId: (await LicenseClass.findById(class3Id).lean())._id, // valid OID placeholder
      type: 'NEW_LOCAL_LICENSE',
      applicantPersonId: citizen1PersonId,
      applicationDate: new Date(baseNow.getTime() - 10 * 24 * 60 * 60 * 1000),
      status: 'pending_payment',
      channel: 'portal',
      fees: { applicationFeePiasters: 25000, paidApplicationFeePiasters: 0 },
      licenseClassId: class3Id,
      activeKey: `TEST-UNPAID-${Date.now()}`,
    });

    const holdPayment = await Payment.create({
      paymentNumber: await getNextSequence('payment', null, 900001),
      payerPersonId: citizen1PersonId,
      applicationId: appDoc._id,
      items: [
        {
          purpose: 'test_fee',
          target: { kind: 'testAppointment', id: slot._id },
          amountPiasters: 50000,
          description: { ar: 'اختبار نظر', en: 'Vision Test' },
        },
      ],
      amountPiasters: 50000,
      currency: 'EGP',
      method: 'online',
      provider: 'simulated',
      status: 'pending',
      idempotencyKey: `hold-pay-${Date.now()}`,
      expiresAt: new Date(baseNow.getTime() - 5 * 60 * 1000),
    });

    const heldAppt = await TestAppointment.create({
      appointmentNumber: await getNextSequence('appointment', null, 3001),
      applicationId: appDoc._id,
      personId: citizen1PersonId,
      testTypeId: visionTestTypeId,
      slotId: slot._id,
      appointmentDate: slotStarts,
      status: 'pending_payment',
      isOpen: true,
      paidFeesPiasters: 0,
      paymentId: holdPayment._id,
      attemptNumber: 1,
      holdExpiresAt: new Date(baseNow.getTime() - 5 * 60 * 1000),
      bookedByAccountType: 'citizen',
    });

    // Scheduled appointment in 12 hours (eligible for 24h reminder) — use WRITTEN type to avoid open appt uniqueness collision
    const writtenType = await TestType.findOne({ code: 'WRITTEN' }).lean();
    const reminderAppt = await TestAppointment.create({
      appointmentNumber: await getNextSequence('appointment', null, 3001),
      applicationId: appDoc._id,
      personId: citizen1PersonId,
      testTypeId: writtenType._id,
      appointmentDate: new Date(baseNow.getTime() + 12 * 60 * 60 * 1000),
      status: 'scheduled',
      isOpen: true,
      paidFeesPiasters: 100000,
      attemptNumber: 1,
      bookedByAccountType: 'citizen',
    });

    // Active license expiring in 15 days (eligible for 30-day expiry alert)
    const adminUser = await User.findOne({ username: 'admin' }).select('_id').lean();
    const driver = await Driver.create({
      driverNumber: await getNextSequence('driver', null, 5001),
      personId: citizen1PersonId,
      createdByUserId: adminUser._id,
    });
    const expiringLic = await License.create({
      licenseNumber: await getNextSequence('license', null, 10001),
      applicationId: appDoc._id,
      driverId: driver._id,
      personId: citizen1PersonId,
      licenseClassId: class3Id,
      issueDate: new Date(baseNow.getTime() - 365 * 24 * 60 * 60 * 1000),
      expirationDate: new Date(baseNow.getTime() + 15 * 24 * 60 * 60 * 1000),
      paidFeesPiasters: 100000,
      isActive: true,
      isDetained: false,
      issueReason: 'first_time',
    });

    // Separate expired pending payment for reconcilePaymentsJob
    const orphanPendingPayment = await Payment.create({
      paymentNumber: await getNextSequence('payment', null, 900001),
      payerPersonId: citizen1PersonId,
      applicationId: appDoc._id,
      items: [
        {
          purpose: 'application_fee',
          target: { kind: 'application', id: appDoc._id },
          amountPiasters: 25000,
          description: { ar: 'رسوم طلب', en: 'App Fee' },
        },
      ],
      amountPiasters: 25000,
      currency: 'EGP',
      method: 'online',
      provider: 'simulated',
      status: 'pending',
      idempotencyKey: `orphan-pay-${Date.now()}`,
      expiresAt: new Date(baseNow.getTime() - 60 * 1000),
    });

    // Run Job 1: Expire Appointment Holds
    const holdRes = await runExpireAppointmentHoldsJob();
    expect(holdRes.expiredCount).toBeGreaterThanOrEqual(1);
    const updatedHoldAppt = await TestAppointment.findById(heldAppt._id).lean();
    expect(updatedHoldAppt.status).toBe('expired');
    const updatedSlot = await TestSlot.findById(slot._id).lean();
    expect(updatedSlot.bookedCount).toBe(0);

    // Run Job 2: Reconcile Expired Payments
    const recRes = await runReconcilePaymentsJob();
    expect(recRes.reconciledCount).toBeGreaterThanOrEqual(1);
    const updatedOrphanPay = await Payment.findById(orphanPendingPayment._id).lean();
    expect(updatedOrphanPay.status).toBe('expired');

    // Run Job 3: Expire Unpaid Applications (> 7 days)
    const expAppsRes = await runExpireUnpaidApplicationsJob();
    expect(expAppsRes.cancelledCount).toBeGreaterThanOrEqual(1);
    const updatedApp = await Application.findById(appDoc._id).lean();
    expect(updatedApp.status).toBe('cancelled');

    // Run Job 4: Appointment 24h Reminders (run twice to verify no duplicate)
    const rem1 = await runSendAppointmentRemindersJob();
    expect(rem1.sentCount).toBe(1);
    const rem2 = await runSendAppointmentRemindersJob();
    expect(rem2.sentCount).toBe(0);
    const updatedRemAppt = await TestAppointment.findById(reminderAppt._id).lean();
    expect(updatedRemAppt.reminderSentAt).toBeTruthy();

    // Run Job 5: 30-Day License Expiry Alerts (run twice to verify no duplicate)
    const exp1 = await runNotifyExpiringLicensesJob();
    expect(exp1.alertedCount).toBe(1);
    const exp2 = await runNotifyExpiringLicensesJob();
    expect(exp2.alertedCount).toBe(0);
    const updatedLic = await License.findById(expiringLic._id).lean();
    expect(updatedLic.expiryAlertSentAt).toBeTruthy();

    const reminderNotif = await Notification.findOne({ templateKey: 'appointment.reminder' }).lean();
    expect(reminderNotif).toBeTruthy();
    const expiryNotif = await Notification.findOne({ templateKey: 'license.expiring_soon' }).lean();
    expect(expiryNotif).toBeTruthy();
  });
});
