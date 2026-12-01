import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { runAllSeeds } from '../../src/seeds/index.js';
import { startTestReplicaSet } from '../helpers/mongoReplicaTestHarness.js';

describe('Phase 4 Integration: Slot Scheduling, Sequential Tests, Retakes & License Issuance', () => {
  let replica;
  let app;
  let adminToken;
  let citizen1Token;
  let citizen2Token;
  let class3Id;
  let visionTypeId;
  let writtenTypeId;
  let practicalTypeId;
  let app1Id;
  let app2Id;
  let visionSlotId;

  beforeAll(async () => {
    replica = await startTestReplicaSet();
    await runAllSeeds();
    app = createApp();

    // Admin login & password change
    const adminLogin = await request(app).post('/api/v1/auth/staff/login').send({
      username: 'admin',
      password: 'AdminChangeMe123!',
    });
    await request(app)
      .post('/api/v1/auth/password/change')
      .set('Authorization', `Bearer ${adminLogin.body.data.accessToken}`)
      .send({ currentPassword: 'AdminChangeMe123!', newPassword: 'DvldPhase4Vault#2026' });

    const adminRelogin = await request(app).post('/api/v1/auth/staff/login').send({
      username: 'admin',
      password: 'DvldPhase4Vault#2026',
    });
    adminToken = adminRelogin.body.data.accessToken;

    const [classesRes, testTypesRes] = await Promise.all([
      request(app).get('/api/v1/public/license-classes'),
      request(app).get('/api/v1/public/test-types'),
    ]);
    class3Id = classesRes.body.data.find((c) => c.code === 3).id;
    visionTypeId = testTypesRes.body.data.find((t) => t.code === 'VISION').id;
    writtenTypeId = testTypesRes.body.data.find((t) => t.code === 'WRITTEN').id;
    practicalTypeId = testTypesRes.body.data.find((t) => t.code === 'PRACTICAL').id;

    // Citizen 1 (24 years old, Class 3 eligible)
    const reg1 = await request(app).post('/api/v1/auth/citizen/register').send({
      nationalId: '30203150101211',
      name: { first: 'طارق', second: 'حسن', third: 'كامل', last: 'سالم' },
      dateOfBirth: '2002-03-15',
      gender: 'male',
      address: { governorateCode: '01', city: 'المعادي', line: 'شارع 9' },
      phone: '01066778899',
      email: 'tarek.salem@example.com',
      password: 'CitizenPass99',
    });
    citizen1Token = reg1.body.data.accessToken;

    // Citizen 2 (used for concurrency & tenant isolation)
    const reg2 = await request(app).post('/api/v1/auth/citizen/register').send({
      nationalId: '30001010101218',
      name: { first: 'Nour', second: 'Adel', third: 'Sami', last: 'Mansour' },
      dateOfBirth: '2000-01-01',
      gender: 'male',
      address: { governorateCode: '01', city: 'Nasr City', line: '10 Abbas St' },
      phone: '01144556677',
      email: 'nour.mansour@example.com',
      password: 'CitizenPass99',
    });
    citizen2Token = reg2.body.data.accessToken;

    const samplePng = await sharp({
      create: { width: 20, height: 20, channels: 3, background: { r: 10, g: 120, b: 200 } },
    })
      .png()
      .toBuffer();

    // Upload photos + docs for both citizens, accept docs & verify identity
    const prepareCitizen = async (cToken) => {
      const profile = await request(app)
        .get('/api/v1/me/profile')
        .set('Authorization', `Bearer ${cToken}`);
      const pId = profile.body.data.id;

      await request(app)
        .put('/api/v1/me/profile/photo')
        .set('Authorization', `Bearer ${cToken}`)
        .attach('file', samplePng, 'photo.png');

      const doc1 = await request(app)
        .post('/api/v1/me/documents')
        .set('Authorization', `Bearer ${cToken}`)
        .field('type', 'national_id_copy')
        .attach('file', samplePng, 'nid.png');
      const doc2 = await request(app)
        .post('/api/v1/me/documents')
        .set('Authorization', `Bearer ${cToken}`)
        .field('type', 'training_certificate')
        .attach('file', samplePng, 'train.png');

      await request(app)
        .post(`/api/v1/people/${pId}/verify-identity`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ notes: 'ID checked' });

      await request(app)
        .post(`/api/v1/documents/${doc1.body.data.id}/accept`)
        .set('Authorization', `Bearer ${adminToken}`);
      await request(app)
        .post(`/api/v1/documents/${doc2.body.data.id}/accept`)
        .set('Authorization', `Bearer ${adminToken}`);

      // Submit & pay & approve Class 3 application
      const submitRes = await request(app)
        .post('/api/v1/me/applications')
        .set('Authorization', `Bearer ${cToken}`)
        .set('Idempotency-Key', `sub-${pId}`)
        .send({
          type: 'NEW_LOCAL_LICENSE',
          licenseClassId: class3Id,
          documentIds: [doc1.body.data.id, doc2.body.data.id],
        });

      await request(app)
        .post(`/api/v1/me/payments/${submitRes.body.data.pendingPaymentId}/simulate`)
        .set('Authorization', `Bearer ${cToken}`)
        .send({ outcome: 'paid' });

      const appId = submitRes.body.data.application.id;
      await request(app)
        .post(`/api/v1/applications/${appId}/approve`)
        .set('Authorization', `Bearer ${adminToken}`);

      return appId;
    };

    app1Id = await prepareCitizen(citizen1Token);
    app2Id = await prepareCitizen(citizen2Token);
  }, 45000);

  afterAll(async () => {
    if (replica) {
      await replica.stop();
    }
  });

  it('executes slot capacity race guard, sequential test enforcement, retake workflow, and atomic T6 issuance', async () => {
    // 1. Staff creates 1 Vision slot with capacity = 1 (48 hours ahead, citizen-bookable)
    const start48h = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const end48h = new Date(start48h.getTime() + 60 * 60 * 1000);
    const slotRes = await request(app)
      .post('/api/v1/test-slots')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        testTypeId: visionTypeId,
        startsAt: start48h.toISOString(),
        endsAt: end48h.toISOString(),
        location: 'Cairo Hall A',
        capacity: 1,
      });
    expect(slotRes.status).toBe(201);
    visionSlotId = slotRes.body.data[0].id;

    // Written slot for later
    const wSlotRes = await request(app)
      .post('/api/v1/test-slots')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        testTypeId: writtenTypeId,
        startsAt: start48h.toISOString(),
        endsAt: end48h.toISOString(),
        location: 'Cairo Lab 1',
        capacity: 5,
      });
    const writtenSlotId = wSlotRes.body.data[0].id;

    // Practical slot defaults to allowCitizenBooking: false (D-06)
    const pSlotRes = await request(app)
      .post('/api/v1/test-slots')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        testTypeId: practicalTypeId,
        startsAt: start48h.toISOString(),
        endsAt: end48h.toISOString(),
        location: 'Cairo Track',
        capacity: 5,
      });
    expect(pSlotRes.body.data[0].allowCitizenBooking).toBe(false);
    const practicalSlotId = pSlotRes.body.data[0].id;

    // 2. Citizen cannot skip Vision to book Written (TEST_SEQUENCE_VIOLATION)
    const skipSeq = await request(app)
      .post('/api/v1/me/test-appointments')
      .set('Authorization', `Bearer ${citizen1Token}`)
      .set('Idempotency-Key', 'skip-seq-1')
      .send({
        applicationId: app1Id,
        testTypeId: writtenTypeId,
        slotId: writtenSlotId,
      });
    expect(skipSeq.status).toBe(422);
    expect(skipSeq.body.error.code).toBe('TEST_SEQUENCE_VIOLATION');

    // 3. Verify citizen self-booking practical is blocked by sequence before Vision passes
    const earlyPractical = await request(app)
      .post('/api/v1/me/test-appointments')
      .set('Authorization', `Bearer ${citizen1Token}`)
      .set('Idempotency-Key', 'self-prac-seq')
      .send({
        applicationId: app1Id,
        testTypeId: practicalTypeId,
        slotId: practicalSlotId,
      });
    expect(earlyPractical.status).toBe(422);
    expect(earlyPractical.body.error.code).toBe('TEST_SEQUENCE_VIOLATION');

    // 4. Parallel slot concurrency race: 2 citizens compete for capacity=1 Vision slot
    const [race1, race2] = await Promise.all([
      request(app)
        .post('/api/v1/me/test-appointments')
        .set('Authorization', `Bearer ${citizen1Token}`)
        .set('Idempotency-Key', 'race-c1')
        .send({ applicationId: app1Id, testTypeId: visionTypeId, slotId: visionSlotId }),
      request(app)
        .post('/api/v1/me/test-appointments')
        .set('Authorization', `Bearer ${citizen2Token}`)
        .set('Idempotency-Key', 'race-c2')
        .send({ applicationId: app2Id, testTypeId: visionTypeId, slotId: visionSlotId }),
    ]);

    const statuses = [race1.status, race2.status].sort();
    expect(statuses).toEqual([201, 409]);
    const winner = race1.status === 201 ? { token: citizen1Token, appId: app1Id, data: race1.body.data } : { token: citizen2Token, appId: app2Id, data: race2.body.data };
    const loserRes = race1.status === 409 ? race1 : race2;
    expect(loserRes.body.error.code).toBe('SLOT_FULL');

    // Double appointment on same open test is rejected even if a 2nd slot exists
    const extraVisionSlot = await request(app)
      .post('/api/v1/test-slots')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        testTypeId: visionTypeId,
        startsAt: start48h.toISOString(),
        endsAt: end48h.toISOString(),
        location: 'Cairo Hall B',
        capacity: 5,
      });
    const extraVisionSlotId = extraVisionSlot.body.data[0].id;

    const dupAppt = await request(app)
      .post('/api/v1/me/test-appointments')
      .set('Authorization', `Bearer ${winner.token}`)
      .set('Idempotency-Key', 'dup-appt-1')
      .send({
        applicationId: winner.appId,
        testTypeId: visionTypeId,
        slotId: extraVisionSlotId,
      });
    expect(dupAppt.status).toBe(409);
    expect(dupAppt.body.error.code).toBe('APPOINTMENT_ALREADY_OPEN');

    // Winner pays Vision test fee (500 EGP = 50000 piasters)
    const payVision = await request(app)
      .post(`/api/v1/me/payments/${winner.data.paymentId}/simulate`)
      .set('Authorization', `Bearer ${winner.token}`)
      .send({ outcome: 'paid' });
    expect(payVision.status).toBe(200);
    expect(payVision.body.data.amountPiasters).toBe(50000);

    // 5. Examiner cannot grade future appointment
    const appt1Id = winner.data.appointment.id;
    const earlyGrade = await request(app)
      .post('/api/v1/tests')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ appointmentId: appt1Id, result: 'pass' });
    expect(earlyGrade.status).toBe(422);
    expect(earlyGrade.body.error.code).toBe('APPOINTMENT_TIME_NOT_REACHED');

    // Staff reschedules appointment to right now, examiner records VISION = FAIL
    await request(app)
      .patch(`/api/v1/test-appointments/${appt1Id}/reschedule`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ appointmentDate: new Date(Date.now() - 60_000).toISOString() });

    const visionFail = await request(app)
      .post('/api/v1/tests')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ appointmentId: appt1Id, result: 'fail', notes: 'Needs corrective glasses' });
    expect(visionFail.status).toBe(201);
    expect(visionFail.body.data.test.result).toBe('fail');
    const failedTestId = visionFail.body.data.test.id;
    const failedTestNumber = visionFail.body.data.test.testNumber;

    // Staff lookup by previousTestNumber works (OR-20)
    const lookupRes = await request(app)
      .get(`/api/v1/tests/lookup?testNumber=${failedTestNumber}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(lookupRes.status).toBe(200);
    expect(lookupRes.body.data.id).toBe(failedTestId);

    // Regular booking without retake fails
    const directBookAfterFail = await request(app)
      .post('/api/v1/me/test-appointments')
      .set('Authorization', `Bearer ${winner.token}`)
      .set('Idempotency-Key', 'no-retake-1')
      .send({
        applicationId: winner.appId,
        testTypeId: visionTypeId,
        slotId: extraVisionSlotId,
      });
    expect(directBookAfterFail.status).toBe(422);

    // 6. Citizen books RETAKE_TEST atomically -> combined 250 + 500 = 750 EGP payment
    const retakeRes = await request(app)
      .post('/api/v1/me/test-appointments/retake')
      .set('Authorization', `Bearer ${winner.token}`)
      .set('Idempotency-Key', 'retake-book-1')
      .send({ failedTestId, slotId: extraVisionSlotId });
    expect(retakeRes.status).toBe(201);
    expect(retakeRes.body.data.amountPiasters).toBe(75000);

    await request(app)
      .post(`/api/v1/me/payments/${retakeRes.body.data.paymentId}/simulate`)
      .set('Authorization', `Bearer ${winner.token}`)
      .send({ outcome: 'paid' });

    const retakeApptId = retakeRes.body.data.appointment.id;
    await request(app)
      .patch(`/api/v1/test-appointments/${retakeApptId}/reschedule`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ appointmentDate: new Date(Date.now() - 60_000).toISOString() });

    const visionPass = await request(app)
      .post('/api/v1/tests')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ appointmentId: retakeApptId, result: 'pass', notes: 'Glasses required' });
    expect(visionPass.status).toBe(201);

    // Verify RETAKE_TEST app became completed
    const retakeAppCheck = await request(app)
      .get(`/api/v1/applications/${retakeRes.body.data.retakeApplicationId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(retakeAppCheck.body.data.status).toBe('completed');

    // 7. Citizen books & pays WRITTEN, staff reschedules to now, examiner passes with score 88
    const wBook = await request(app)
      .post('/api/v1/me/test-appointments')
      .set('Authorization', `Bearer ${winner.token}`)
      .set('Idempotency-Key', 'w-book-1')
      .send({
        applicationId: winner.appId,
        testTypeId: writtenTypeId,
        slotId: writtenSlotId,
      });
    expect(wBook.status).toBe(201);

    await request(app)
      .post(`/api/v1/me/payments/${wBook.body.data.paymentId}/simulate`)
      .set('Authorization', `Bearer ${winner.token}`)
      .send({ outcome: 'paid' });

    await request(app)
      .patch(`/api/v1/test-appointments/${wBook.body.data.appointment.id}/reschedule`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ appointmentDate: new Date(Date.now() - 60_000).toISOString() });

    const writtenPass = await request(app)
      .post('/api/v1/tests')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ appointmentId: wBook.body.data.appointment.id, score: 88 });
    expect(writtenPass.status).toBe(201);
    expect(writtenPass.body.data.test.result).toBe('pass');
    expect(writtenPass.body.data.test.score).toBe(88);

    // 8. Citizen cannot self-book Practical once eligible (CITIZEN_BOOKING_DISABLED per D-06)
    const selfPractical = await request(app)
      .post('/api/v1/me/test-appointments')
      .set('Authorization', `Bearer ${winner.token}`)
      .set('Idempotency-Key', 'self-prac-d06')
      .send({
        applicationId: winner.appId,
        testTypeId: practicalTypeId,
        slotId: practicalSlotId,
      });
    expect(selfPractical.status).toBe(403);
    expect(selfPractical.body.error.code).toBe('CITIZEN_BOOKING_DISABLED');

    // Verify passing Written auto-assigned Practical (pending_payment, cash-at-unit, no hold expiry)
    const winnerAppPrac = await request(app)
      .get(`/api/v1/me/applications/${winner.appId}`)
      .set('Authorization', `Bearer ${winner.token}`);
    expect(winnerAppPrac.status).toBe(200);
    const practicalStep = winnerAppPrac.body.data.testProgress.requiredTests.find(
      (s) => s.testType.code === 'PRACTICAL'
    );
    expect(practicalStep.status).toBe('pending_payment');
    expect(practicalStep.openAppointment.slotId).toBe(practicalSlotId);
    expect(practicalStep.openAppointment.isCashAtUnit).toBe(true);
    expect(practicalStep.openAppointment.holdExpiresAt).toBeNull();
    const autoAssignedPracApptId = practicalStep.openAppointment.id;

    // Staff reschedules auto-assigned PRACTICAL appointment & collects cash in one atomic step
    const pReschedPay = await request(app)
      .patch(`/api/v1/test-appointments/${autoAssignedPracApptId}/reschedule`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        appointmentDate: new Date(Date.now() - 60_000).toISOString(),
        collectCashNow: true,
      });
    expect(pReschedPay.status).toBe(200);
    expect(pReschedPay.body.data.status).toBe('scheduled');
    expect(pReschedPay.body.data.paymentId).toBeTruthy();

    const pracPass = await request(app)
      .post('/api/v1/tests')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ appointmentId: autoAssignedPracApptId, result: 'pass' });
    expect(pracPass.status).toBe(201);
    expect(pracPass.body.data.ownerApplicationStatus).toBe('ready_for_issuance');
    expect(pracPass.body.data.ownerAdvancedToReady).toBe(true);

    // 9. Issuance guard refuses BEFORE license_fee is paid
    const earlyIssue = await request(app)
      .post('/api/v1/licenses/issue')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ applicationId: winner.appId });
    expect(earlyIssue.status).toBe(422);
    expect(earlyIssue.body.error.code).toBe('PAYMENT_REQUIRED');

    // Citizen pays Class 3 Issuance Fee (1,000 EGP = 100000 piasters)
    const initClassPay = await request(app)
      .post('/api/v1/me/payments')
      .set('Authorization', `Bearer ${winner.token}`)
      .set('Idempotency-Key', 'class-fee-1')
      .send({ applicationId: winner.appId, purpose: 'license_fee' });
    expect(initClassPay.status).toBe(201);
    expect(initClassPay.body.data.amountPiasters).toBe(100000);

    await request(app)
      .post(`/api/v1/me/payments/${initClassPay.body.data.id}/simulate`)
      .set('Authorization', `Bearer ${winner.token}`)
      .send({ outcome: 'paid' });

    // Issuance checklist is now ready
    const checkRes = await request(app)
      .get(`/api/v1/applications/${winner.appId}/issuance-check`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(checkRes.status).toBe(200);
    expect(checkRes.body.data.ready).toBe(true);

    // T6 Atomic License Issuance
    const issueRes = await request(app)
      .post('/api/v1/licenses/issue')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ applicationId: winner.appId });
    expect(issueRes.status).toBe(201);
    expect(issueRes.body.data.derivedStatus).toBe('active');
    expect(issueRes.body.data.notes).toContain('Glasses required');
    expect(issueRes.body.data.paidFeesPiasters).toBe(100000);

    // Citizen can view own license; cross-tenant Citizen gets 404
    const otherToken = winner.token === citizen1Token ? citizen2Token : citizen1Token;
    const myLic = await request(app)
      .get(`/api/v1/me/licenses/${issueRes.body.data.id}`)
      .set('Authorization', `Bearer ${winner.token}`);
    expect(myLic.status).toBe(200);

    const foreignLic = await request(app)
      .get(`/api/v1/me/licenses/${issueRes.body.data.id}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(foreignLic.status).toBe(404);

    // Drivers & Licenses staff inquiry endpoints return the new records
    const driversRes = await request(app)
      .get('/api/v1/drivers')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(driversRes.status).toBe(200);
    expect(driversRes.body.data.length).toBeGreaterThanOrEqual(1);
    expect(driversRes.body.data[0].activeLicenses).toBe(1);

    // 10. Verify inline document preview + 3-Strike Exam No-Show Policy on the remaining citizen's application
    const loserAppId = winner.appId === app1Id ? app2Id : app1Id;
    const loserAppDetail0 = await request(app)
      .get(`/api/v1/me/applications/${loserAppId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(loserAppDetail0.status).toBe(200);
    const previewFileId = loserAppDetail0.body.data.documents[0].file.id;

    const previewRes = await request(app)
      .get(`/api/v1/files/${previewFileId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(previewRes.status).toBe(200);
    expect(previewRes.headers['content-disposition']).toMatch(/^inline;/);

    const start72h = new Date(Date.now() + 72 * 60 * 60 * 1000);
    const end72h = new Date(start72h.getTime() + 60 * 60 * 1000);
    const nsSlotRes = await request(app)
      .post('/api/v1/test-slots')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        testTypeId: visionTypeId,
        startsAt: start72h.toISOString(),
        endsAt: end72h.toISOString(),
        location: 'Cairo Hall C',
        capacity: 5,
      });
    const nsSlotId = nsSlotRes.body.data[0].id;

    // Initial booking (pays 500 EGP) -> scheduled
    const initBook = await request(app)
      .post('/api/v1/me/test-appointments')
      .set('Authorization', `Bearer ${otherToken}`)
      .set('Idempotency-Key', 'ns-init-1')
      .send({ applicationId: loserAppId, testTypeId: visionTypeId, slotId: nsSlotId });
    expect(initBook.status).toBe(201);
    expect(initBook.body.data.amountPiasters).toBe(50000);

    await request(app)
      .post(`/api/v1/me/payments/${initBook.body.data.paymentId}/simulate`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ outcome: 'paid' });

    // Guard: cannot mark no-show before the scheduled appointment time arrives
    const earlyNoShow = await request(app)
      .post(`/api/v1/test-appointments/${initBook.body.data.appointment.id}/no-show`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(earlyNoShow.status).toBe(422);
    expect(earlyNoShow.body.error.code).toBe('APPOINTMENT_TIME_NOT_REACHED');

    // Move appointment into the past so examiner can mark no-show
    await request(app)
      .patch(`/api/v1/test-appointments/${initBook.body.data.appointment.id}/reschedule`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ appointmentDate: new Date(Date.now() - 60_000).toISOString() });

    // STRIKE 1: Examiner marks no-show -> citizen gets 1st rebook FREE (0 EGP, immediately scheduled)
    const strike1 = await request(app)
      .post(`/api/v1/test-appointments/${initBook.body.data.appointment.id}/no-show`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(strike1.status).toBe(200);
    expect(strike1.body.data.noShowCount).toBe(1);
    expect(strike1.body.data.applicationCancelled).toBe(false);

    const appAfterStrike1 = await request(app)
      .get(`/api/v1/me/applications/${loserAppId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    const visionStep1 = appAfterStrike1.body.data.testProgress.requiredTests[0];
    expect(visionStep1.status).toBe('no_show_rebook');
    expect(visionStep1.rebookRequiresFee).toBe(false);
    expect(visionStep1.rebookFeePiasters).toBe(0);

    const apptsList1 = await request(app)
      .get('/api/v1/me/test-appointments')
      .set('Authorization', `Bearer ${otherToken}`);
    expect(apptsList1.body.data[0].canRebook).toBe(true);
    expect(apptsList1.body.data[0].rebookRequiresFee).toBe(false);

    const freeRebook = await request(app)
      .post('/api/v1/me/test-appointments')
      .set('Authorization', `Bearer ${otherToken}`)
      .set('Idempotency-Key', 'ns-rebook-free')
      .send({ applicationId: loserAppId, testTypeId: visionTypeId, slotId: nsSlotId });
    expect(freeRebook.status).toBe(201);
    expect(freeRebook.body.data.isFreeNoShowRebook).toBe(true);
    expect(freeRebook.body.data.amountPiasters).toBe(0);
    expect(freeRebook.body.data.paymentId).toBeNull();
    expect(freeRebook.body.data.appointment.status).toBe('scheduled');

    await request(app)
      .patch(`/api/v1/test-appointments/${freeRebook.body.data.appointment.id}/reschedule`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ appointmentDate: new Date(Date.now() - 60_000).toISOString() });

    // STRIKE 2: Examiner marks 2nd no-show -> citizen rebook now requires paying new test fee (500 EGP)
    const strike2 = await request(app)
      .post(`/api/v1/test-appointments/${freeRebook.body.data.appointment.id}/no-show`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(strike2.status).toBe(200);
    expect(strike2.body.data.noShowCount).toBe(2);
    expect(strike2.body.data.applicationCancelled).toBe(false);

    const appAfterStrike2 = await request(app)
      .get(`/api/v1/me/applications/${loserAppId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    const visionStep2 = appAfterStrike2.body.data.testProgress.requiredTests[0];
    expect(visionStep2.status).toBe('no_show_rebook');
    expect(visionStep2.rebookRequiresFee).toBe(true);
    expect(visionStep2.rebookFeePiasters).toBe(50000);

    const paidRebook = await request(app)
      .post('/api/v1/me/test-appointments')
      .set('Authorization', `Bearer ${otherToken}`)
      .set('Idempotency-Key', 'ns-rebook-paid')
      .send({ applicationId: loserAppId, testTypeId: visionTypeId, slotId: nsSlotId });
    expect(paidRebook.status).toBe(201);
    expect(paidRebook.body.data.amountPiasters).toBe(50000);
    expect(paidRebook.body.data.paymentId).toBeTruthy();
    expect(paidRebook.body.data.appointment.status).toBe('pending_payment');

    await request(app)
      .post(`/api/v1/me/payments/${paidRebook.body.data.paymentId}/simulate`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ outcome: 'paid' });

    await request(app)
      .patch(`/api/v1/test-appointments/${paidRebook.body.data.appointment.id}/reschedule`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ appointmentDate: new Date(Date.now() - 60_000).toISOString() });

    // STRIKE 3: Examiner marks 3rd no-show -> entire license application is auto-cancelled!
    const strike3 = await request(app)
      .post(`/api/v1/test-appointments/${paidRebook.body.data.appointment.id}/no-show`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(strike3.status).toBe(200);
    expect(strike3.body.data.noShowCount).toBe(3);
    expect(strike3.body.data.applicationCancelled).toBe(true);

    const appAfterStrike3 = await request(app)
      .get(`/api/v1/me/applications/${loserAppId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(appAfterStrike3.body.data.status).toBe('cancelled');
    expect(appAfterStrike3.body.data.cancellationReason).toBe('AUTO_CANCELLED_NO_SHOW_LIMIT');

    // Citizen can immediately start a brand-new Class 3 application from scratch
    const freshElig = await request(app)
      .post('/api/v1/me/eligibility')
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ type: 'NEW_LOCAL_LICENSE', licenseClassId: class3Id });
    expect(freshElig.status).toBe(200);
    expect(freshElig.body.data.eligible).toBe(true);
  });

  it('resets no-show count per exam on pass, deletes unbooked slots, and FIFO auto-assigns non-self-bookable slots', async () => {
    const start48h = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const end48h = new Date(start48h.getTime() + 60 * 60 * 1000);
    const start72h = new Date(Date.now() + 72 * 60 * 60 * 1000);
    const end72h = new Date(start72h.getTime() + 60 * 60 * 1000);

    // 1. Delete slot guard: booked slot cannot be deleted; unbooked slot can be deleted
    const emptySlotRes = await request(app)
      .post('/api/v1/test-slots')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        testTypeId: visionTypeId,
        startsAt: start72h.toISOString(),
        endsAt: end72h.toISOString(),
        location: 'Delete Test Hall',
        capacity: 2,
      });
    expect(emptySlotRes.status).toBe(201);
    const emptySlotId = emptySlotRes.body.data[0].id;

    const delEmpty = await request(app)
      .delete(`/api/v1/test-slots/${emptySlotId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delEmpty.status).toBe(200);
    expect(delEmpty.body.data.deleted).toBe(true);

    // 2. Per-exam no-show reset + FIFO non-self-bookable slot auto-assignment
    const setupEligibleApplicant = async (nationalId, phone, email) => {
      const reg = await request(app).post('/api/v1/auth/citizen/register').send({
        nationalId,
        name: { first: 'كريم', second: 'علي', third: 'محمود', last: 'سعيد' },
        dateOfBirth: '2002-03-15',
        gender: 'male',
        address: { governorateCode: '01', city: 'Cairo', line: '15 Tahrir St' },
        phone,
        email,
        password: 'CitizenPass99',
      });
      expect(reg.status).toBe(201);
      const token = reg.body.data.accessToken;

      const samplePng = await sharp({
        create: { width: 20, height: 20, channels: 3, background: { r: 10, g: 120, b: 200 } },
      })
        .png()
        .toBuffer();

      const profile = await request(app)
        .get('/api/v1/me/profile')
        .set('Authorization', `Bearer ${token}`);
      const personId = profile.body.data.id;

      await request(app)
        .put('/api/v1/me/profile/photo')
        .set('Authorization', `Bearer ${token}`)
        .attach('file', samplePng, 'photo.png');

      const doc1 = await request(app)
        .post('/api/v1/me/documents')
        .set('Authorization', `Bearer ${token}`)
        .field('type', 'national_id_copy')
        .attach('file', samplePng, 'nid.png');
      const doc2 = await request(app)
        .post('/api/v1/me/documents')
        .set('Authorization', `Bearer ${token}`)
        .field('type', 'training_certificate')
        .attach('file', samplePng, 'train.png');

      await request(app)
        .post(`/api/v1/people/${personId}/verify-identity`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ notes: 'Verified' });
      await request(app)
        .post(`/api/v1/documents/${doc1.body.data.id}/accept`)
        .set('Authorization', `Bearer ${adminToken}`);
      await request(app)
        .post(`/api/v1/documents/${doc2.body.data.id}/accept`)
        .set('Authorization', `Bearer ${adminToken}`);

      const sub = await request(app)
        .post('/api/v1/me/applications')
        .set('Authorization', `Bearer ${token}`)
        .set('Idempotency-Key', `fifo-sub-${personId}`)
        .send({
          type: 'NEW_LOCAL_LICENSE',
          licenseClassId: class3Id,
          documentIds: [doc1.body.data.id, doc2.body.data.id],
        });
      await request(app)
        .post(`/api/v1/me/payments/${sub.body.data.pendingPaymentId}/simulate`)
        .set('Authorization', `Bearer ${token}`)
        .send({ outcome: 'paid' });

      const createdAppId = sub.body.data.application.id;
      await request(app)
        .post(`/api/v1/applications/${createdAppId}/approve`)
        .set('Authorization', `Bearer ${adminToken}`);

      return { token, appId: createdAppId };
    };

    const c1 = await setupEligibleApplicant('30203150101231', '01099887701', 'karim1@example.com');
    const c2 = await setupEligibleApplicant('30203150101251', '01099887702', 'karim2@example.com');

    // Create a non-self-bookable Vision slot with capacity=1 -> c1 (earlier applicationDate/createdAt) gets auto-assigned FIFO
    const restrictedVisionSlotRes = await request(app)
      .post('/api/v1/test-slots')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        testTypeId: visionTypeId,
        startsAt: start48h.toISOString(),
        endsAt: end48h.toISOString(),
        location: 'Restricted Unit Room',
        capacity: 1,
        allowCitizenBooking: false,
      });
    expect(restrictedVisionSlotRes.status).toBe(201);
    const rSlot1Id = restrictedVisionSlotRes.body.data[0].id;
    expect(restrictedVisionSlotRes.body.data[0].bookedCount).toBe(1);

    // Attempting to delete booked slot returns 409 SLOT_HAS_BOOKINGS
    const delBooked = await request(app)
      .delete(`/api/v1/test-slots/${rSlot1Id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delBooked.status).toBe(409);
    expect(delBooked.body.error.code).toBe('SLOT_HAS_BOOKINGS');

    // Verify c1 has pending_payment appointment; c2 still awaits unit scheduling
    const [c1App1, c2App1] = await Promise.all([
      request(app).get(`/api/v1/me/applications/${c1.appId}`).set('Authorization', `Bearer ${c1.token}`),
      request(app).get(`/api/v1/me/applications/${c2.appId}`).set('Authorization', `Bearer ${c2.token}`),
    ]);
    const c1Vision = c1App1.body.data.testProgress.requiredTests[0];
    const c2Vision = c2App1.body.data.testProgress.requiredTests[0];
    expect(c1Vision.status).toBe('pending_payment');
    expect(c1Vision.openAppointment.isCashAtUnit).toBe(true);
    expect(c1Vision.openAppointment.slotId).toBe(rSlot1Id);
    expect(c2Vision.status).toBe('pending_booking');

    // Create second restricted Vision slot -> c2 is auto-assigned automatically!
    const restrictedVisionSlot2 = await request(app)
      .post('/api/v1/test-slots')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        testTypeId: visionTypeId,
        startsAt: start72h.toISOString(),
        endsAt: end72h.toISOString(),
        location: 'Restricted Unit Room 2',
        capacity: 1,
        allowCitizenBooking: false,
      });
    expect(restrictedVisionSlot2.status).toBe(201);
    expect(restrictedVisionSlot2.body.data[0].bookedCount).toBe(1);

    // Collect cash for c1's auto-assigned appointment, mark 1 no-show, then rebook & pass Vision -> no-show count resets to 0 on Written!
    const cashPay = await request(app)
      .post('/api/v1/payments/cash')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', 'c1-vision-cash')
      .send({
        applicationId: c1.appId,
        appointmentId: c1Vision.openAppointment.id,
        purpose: 'test_fee',
      });
    expect(cashPay.status).toBe(201);

    await request(app)
      .patch(`/api/v1/test-appointments/${c1Vision.openAppointment.id}/reschedule`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ appointmentDate: new Date(Date.now() - 60_000).toISOString() });

    const strike1Res = await request(app)
      .post(`/api/v1/test-appointments/${c1Vision.openAppointment.id}/no-show`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(strike1Res.status).toBe(200);
    expect(strike1Res.body.data.noShowCount).toBe(1);

    const c1AfterNs = await request(app)
      .get(`/api/v1/me/applications/${c1.appId}`)
      .set('Authorization', `Bearer ${c1.token}`);
    expect(c1AfterNs.body.data.testProgress.activeNoShowCount).toBe(1);

    // Since rSlot1Id (allowCitizenBooking: false) was freed, strike1 auto-assigned the 1st-strike free rebook (scheduled)!
    const rebookAppt = c1AfterNs.body.data.testProgress.requiredTests[0].openAppointment;
    expect(rebookAppt).toBeTruthy();
    expect(rebookAppt.status).toBe('scheduled');

    await request(app)
      .patch(`/api/v1/test-appointments/${rebookAppt.id}/reschedule`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ appointmentDate: new Date(Date.now() - 60_000).toISOString() });

    const visionPass = await request(app)
      .post('/api/v1/tests')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ appointmentId: rebookAppt.id, result: 'pass' });
    expect(visionPass.status).toBe(201);

    // Moving to Written resets activeNoShowCount to 0!
    const c1AfterPass = await request(app)
      .get(`/api/v1/me/applications/${c1.appId}`)
      .set('Authorization', `Bearer ${c1.token}`);
    expect(c1AfterPass.body.data.testProgress.activeNoShowCount).toBe(0);
    expect(c1AfterPass.body.data.testProgress.noShowCount).toBe(0);
    expect(c1AfterPass.body.data.testProgress.requiredTests[0].noShowCount).toBe(0);
  });
});
