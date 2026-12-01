import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { License } from '../../src/modules/licensing/license.model.js';
import { runAllSeeds } from '../../src/seeds/index.js';
import { startTestReplicaSet } from '../helpers/mongoReplicaTestHarness.js';

describe('Phase 5 Integration: Renewal, Lost/Damaged Replacements, Detentions & International License', () => {
  let replica;
  let app;
  let adminToken;
  let citizenToken;
  let class3Id;
  let visionTypeId;
  let writtenTypeId;
  let practicalTypeId;
  let originalLicense;

  beforeAll(async () => {
    replica = await startTestReplicaSet();
    await runAllSeeds();
    app = createApp();

    const adminLogin = await request(app).post('/api/v1/auth/staff/login').send({
      username: 'admin',
      password: 'AdminChangeMe123!',
    });
    await request(app)
      .post('/api/v1/auth/password/change')
      .set('Authorization', `Bearer ${adminLogin.body.data.accessToken}`)
      .send({ currentPassword: 'AdminChangeMe123!', newPassword: 'DvldPhase5Vault#2026' });

    const adminRelogin = await request(app).post('/api/v1/auth/staff/login').send({
      username: 'admin',
      password: 'DvldPhase5Vault#2026',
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

    // Citizen registered WITHOUT nameEn initially to verify LATIN_NAME_REQUIRED guard
    const reg = await request(app).post('/api/v1/auth/citizen/register').send({
      nationalId: '30106150101215',
      name: { first: 'رامي', second: 'سمير', third: 'فوزي', last: 'نبيل' },
      dateOfBirth: '2001-06-15',
      gender: 'male',
      address: { governorateCode: '01', city: 'المعادي', line: 'شارع 9' },
      phone: '01099887755',
      email: 'rami.nabil@example.com',
      password: 'CitizenPass99',
    });
    citizenToken = reg.body.data.accessToken;
    const personId = reg.body.data.user.person.id;

    const samplePng = await sharp({
      create: { width: 20, height: 20, channels: 3, background: { r: 20, g: 120, b: 180 } },
    })
      .png()
      .toBuffer();

    await request(app)
      .put('/api/v1/me/profile/photo')
      .set('Authorization', `Bearer ${citizenToken}`)
      .attach('file', samplePng, 'photo.png');

    const doc1 = await request(app)
      .post('/api/v1/me/documents')
      .set('Authorization', `Bearer ${citizenToken}`)
      .field('type', 'national_id_copy')
      .attach('file', samplePng, 'nid.png');
    const doc2 = await request(app)
      .post('/api/v1/me/documents')
      .set('Authorization', `Bearer ${citizenToken}`)
      .field('type', 'training_certificate')
      .attach('file', samplePng, 'train.png');

    await request(app)
      .post(`/api/v1/people/${personId}/verify-identity`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ notes: 'Verified at counter' });
    await request(app)
      .post(`/api/v1/documents/${doc1.body.data.id}/accept`)
      .set('Authorization', `Bearer ${adminToken}`);
    await request(app)
      .post(`/api/v1/documents/${doc2.body.data.id}/accept`)
      .set('Authorization', `Bearer ${adminToken}`);

    // Fast-track First-Time Class 3 License via staff cash/booking
    const sub = await request(app)
      .post('/api/v1/applications')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        applicantPersonId: personId,
        type: 'NEW_LOCAL_LICENSE',
        licenseClassId: class3Id,
        documentIds: [doc1.body.data.id, doc2.body.data.id],
        collectCashNow: true,
      });
    const appId = sub.body.data.application.id;
    await request(app)
      .post(`/api/v1/applications/${appId}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);

    const passTest = async (testTypeId, extra = { result: 'pass' }) => {
      const appt = await request(app)
        .post('/api/v1/test-appointments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          applicationId: appId,
          testTypeId,
          appointmentDate: new Date(Date.now() - 60_000).toISOString(),
          collectCashNow: true,
        });
      await request(app)
        .post('/api/v1/tests')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ appointmentId: appt.body.data.appointment.id, ...extra });
    };

    await passTest(visionTypeId, { result: 'pass', notes: 'Clear vision' });
    await passTest(writtenTypeId, { score: 92 });
    await passTest(practicalTypeId, { result: 'pass' });

    await request(app)
      .post('/api/v1/payments/cash')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ applicationId: appId, purpose: 'license_fee' });

    const issued = await request(app)
      .post('/api/v1/licenses/issue')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ applicationId: appId });
    expect(issued.status).toBe(201);
    originalLicense = issued.body.data;
  }, 45000);

  afterAll(async () => {
    if (replica) {
      await replica.stop();
    }
  });

  it('executes Lost/Damaged replacements (D-11), Detain/Release (T8/T9), International (T10/D-12), and Renewal (D-09/D-10)', async () => {
    // 1. Early Renewal blocked while license expires in 10 years (LICENSE_NOT_EXPIRED per D-09)
    const earlyRenewElig = await request(app)
      .post('/api/v1/me/eligibility')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({ type: 'RENEW_LICENSE', sourceLicenseId: originalLicense.id });
    expect(earlyRenewElig.status).toBe(200);
    expect(earlyRenewElig.body.data.eligible).toBe(false);
    expect(earlyRenewElig.body.data.reasons[0].code).toBe('LICENSE_NOT_EXPIRED');

    // 2. Service 4: Lost Replacement (1,000 EGP) -> NO card surrender required, retains expirationDate (D-11)
    const lostSubmit = await request(app)
      .post('/api/v1/me/applications')
      .set('Authorization', `Bearer ${citizenToken}`)
      .set('Idempotency-Key', 'lost-rep-1')
      .send({ type: 'REPLACE_LOST_LICENSE', sourceLicenseId: originalLicense.id });
    expect(lostSubmit.status).toBe(201);

    await request(app)
      .post(`/api/v1/me/payments/${lostSubmit.body.data.pendingPaymentId}/simulate`)
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({ outcome: 'paid' });

    const lostApprove = await request(app)
      .post(`/api/v1/applications/${lostSubmit.body.data.application.id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(lostApprove.body.data.status).toBe('ready_for_issuance');

    const lostIssued = await request(app)
      .post('/api/v1/licenses/replace')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        applicationId: lostSubmit.body.data.application.id,
        oldLicenseSurrendered: false,
      });
    expect(lostIssued.status).toBe(201);
    const lostReplacementLicense = lostIssued.body.data;
    expect(lostReplacementLicense.issueReason).toBe('lost_replacement');
    expect(lostReplacementLicense.replacesLicenseId).toBe(originalLicense.id);
    // D-11: exact original expiration date retained
    expect(new Date(lostReplacementLicense.expirationDate).toISOString()).toBe(
      new Date(originalLicense.expirationDate).toISOString()
    );

    // 3. Service 5: Damaged Replacement -> MUST surrender damaged card (DAMAGED_LICENSE_NOT_SURRENDERED)
    const dmgSubmit = await request(app)
      .post('/api/v1/me/applications')
      .set('Authorization', `Bearer ${citizenToken}`)
      .set('Idempotency-Key', 'dmg-rep-1')
      .send({ type: 'REPLACE_DAMAGED_LICENSE', sourceLicenseId: lostReplacementLicense.id });
    expect(dmgSubmit.status).toBe(201);

    await request(app)
      .post(`/api/v1/me/payments/${dmgSubmit.body.data.pendingPaymentId}/simulate`)
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({ outcome: 'paid' });

    await request(app)
      .post(`/api/v1/applications/${dmgSubmit.body.data.application.id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);

    const dmgNoSurrender = await request(app)
      .post('/api/v1/licenses/replace')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        applicationId: dmgSubmit.body.data.application.id,
        oldLicenseSurrendered: false,
      });
    expect(dmgNoSurrender.status).toBe(422);
    expect(dmgNoSurrender.body.error.code).toBe('DAMAGED_LICENSE_NOT_SURRENDERED');

    const dmgIssued = await request(app)
      .post('/api/v1/licenses/replace')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        applicationId: dmgSubmit.body.data.application.id,
        oldLicenseSurrendered: true,
      });
    expect(dmgIssued.status).toBe(201);
    const activeLocalLicense = dmgIssued.body.data;
    expect(activeLocalLicense.issueReason).toBe('damaged_replacement');
    expect(new Date(activeLocalLicense.expirationDate).toISOString()).toBe(
      new Date(originalLicense.expirationDate).toISOString()
    );

    // 4. Service 6 & Detentions: T8 Detain -> Double Detain Blocked -> Combined 2-item Release Payment -> T9 Release
    const detainRes = await request(app)
      .post('/api/v1/detentions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        licenseNumber: activeLocalLicense.licenseNumber,
        fineFeesPiasters: 150000,
        reason: 'Expired insurance & signal violation',
        reasonCode: 'traffic_violation',
      });
    expect(detainRes.status).toBe(201);
    const detention = detainRes.body.data;

    const doubleDetain = await request(app)
      .post('/api/v1/detentions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        licenseNumber: activeLocalLicense.licenseNumber,
        fineFeesPiasters: 50000,
        reason: 'Duplicate detain attempt',
      });
    expect(doubleDetain.status).toBe(409);
    expect(doubleDetain.body.error.code).toBe('LICENSE_DETAINED');

    // Services blocked while license is detained
    const intlWhileDetained = await request(app)
      .post('/api/v1/me/eligibility')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({ type: 'NEW_INTERNATIONAL_LICENSE', sourceLicenseId: activeLocalLicense.id });
    expect(intlWhileDetained.body.data.eligible).toBe(false);
    expect(intlWhileDetained.body.data.reasons.some((r) => r.code === 'LICENSE_DETAINED')).toBe(true);

    // Submit Release Detained License (single combined 250 + 1,500 = 1,750 EGP payment)
    const relSubmit = await request(app)
      .post('/api/v1/me/applications')
      .set('Authorization', `Bearer ${citizenToken}`)
      .set('Idempotency-Key', 'release-det-1')
      .send({ type: 'RELEASE_DETAINED_LICENSE', detentionId: detention.id });
    expect(relSubmit.status).toBe(201);
    expect(relSubmit.body.data.payment.amountPiasters).toBe(175000);
    expect(relSubmit.body.data.payment.items.length).toBe(2);

    await request(app)
      .post(`/api/v1/me/payments/${relSubmit.body.data.pendingPaymentId}/simulate`)
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({ outcome: 'paid' });

    await request(app)
      .post(`/api/v1/applications/${relSubmit.body.data.application.id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);

    const released = await request(app)
      .post('/api/v1/detentions/release')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ applicationId: relSubmit.body.data.application.id });
    expect(released.status).toBe(200);
    expect(released.body.data.isReleased).toBe(true);

    // 5. Service 7: International Driving License (LATIN_NAME_REQUIRED -> update nameEn -> T10 -> D-12 expiry cap & supersede)
    const intlMissingLatin = await request(app)
      .post('/api/v1/me/eligibility')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({ type: 'NEW_INTERNATIONAL_LICENSE', sourceLicenseId: activeLocalLicense.id });
    expect(intlMissingLatin.body.data.eligible).toBe(false);
    expect(intlMissingLatin.body.data.reasons[0].code).toBe('LATIN_NAME_REQUIRED');

    await request(app)
      .patch('/api/v1/me/profile')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        nameEn: { first: 'Ramy', second: 'Samir', third: 'Fawzy', last: 'Nabil' },
      });

    // Set local Class 3 license to expire in 20 days -> BOTH tests D-12 cap (< 1 yr) AND Renewal 30-day window!
    const in20Days = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000);
    await License.updateOne(
      { _id: activeLocalLicense.id },
      { $set: { expirationDate: in20Days } }
    );

    const intlSubmit1 = await request(app)
      .post('/api/v1/me/applications')
      .set('Authorization', `Bearer ${citizenToken}`)
      .set('Idempotency-Key', 'intl-1')
      .send({ type: 'NEW_INTERNATIONAL_LICENSE', sourceLicenseId: activeLocalLicense.id });
    expect(intlSubmit1.status).toBe(201);

    await request(app)
      .post(`/api/v1/me/payments/${intlSubmit1.body.data.pendingPaymentId}/simulate`)
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({ outcome: 'paid' });

    await request(app)
      .post(`/api/v1/applications/${intlSubmit1.body.data.application.id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);

    const intlIssued1 = await request(app)
      .post('/api/v1/international-licenses/issue')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ applicationId: intlSubmit1.body.data.application.id });
    expect(intlIssued1.status).toBe(201);
    // Approved D-12: International expiry capped at local Class 3 expiry (20 days < 1 year)
    expect(new Date(intlIssued1.body.data.expirationDate).getTime()).toBeLessThanOrEqual(
      in20Days.getTime()
    );

    // Issuing a 2nd International License supersedes the 1st atomically
    const intlSubmit2 = await request(app)
      .post('/api/v1/me/applications')
      .set('Authorization', `Bearer ${citizenToken}`)
      .set('Idempotency-Key', 'intl-2')
      .send({ type: 'NEW_INTERNATIONAL_LICENSE', sourceLicenseId: activeLocalLicense.id });
    expect(intlSubmit2.status).toBe(201);
    await request(app)
      .post(`/api/v1/me/payments/${intlSubmit2.body.data.pendingPaymentId}/simulate`)
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({ outcome: 'paid' });
    await request(app)
      .post(`/api/v1/applications/${intlSubmit2.body.data.application.id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);
    const intlIssued2 = await request(app)
      .post('/api/v1/international-licenses/issue')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ applicationId: intlSubmit2.body.data.application.id });
    expect(intlIssued2.status).toBe(201);

    const myIntls = await request(app)
      .get('/api/v1/me/international-licenses')
      .set('Authorization', `Bearer ${citizenToken}`);
    expect(myIntls.body.data.filter((x) => x.isActive).length).toBe(1);
    expect(myIntls.body.data.length).toBe(2);

    // 6. Service 3: Renewal inside 30-day window (20 days remaining)
    const renewSub = await request(app)
      .post('/api/v1/me/applications')
      .set('Authorization', `Bearer ${citizenToken}`)
      .set('Idempotency-Key', 'renew-1')
      .send({ type: 'RENEW_LICENSE', sourceLicenseId: activeLocalLicense.id });
    expect(renewSub.status).toBe(201);
    const renewAppId = renewSub.body.data.application.id;

    await request(app)
      .post(`/api/v1/me/payments/${renewSub.body.data.pendingPaymentId}/simulate`)
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({ outcome: 'paid' });

    const renewApprove = await request(app)
      .post(`/api/v1/applications/${renewAppId}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(renewApprove.body.data.status).toBe('in_progress');

    // Vision test only for Renewal
    const vAppt = await request(app)
      .post('/api/v1/test-appointments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        applicationId: renewAppId,
        testTypeId: visionTypeId,
        appointmentDate: new Date(Date.now() - 60_000).toISOString(),
        collectCashNow: true,
      });
    const vPass = await request(app)
      .post('/api/v1/tests')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ appointmentId: vAppt.body.data.appointment.id, result: 'pass' });
    expect(vPass.body.data.ownerApplicationStatus).toBe('ready_for_issuance');

    // Class Fee paid once at renewal issuance (D-10)
    await request(app)
      .post('/api/v1/payments/cash')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ applicationId: renewAppId, purpose: 'license_fee' });

    // Refuses without old card surrender
    const renewNoSurrender = await request(app)
      .post('/api/v1/licenses/renew')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ applicationId: renewAppId, oldLicenseSurrendered: false });
    expect(renewNoSurrender.status).toBe(422);
    expect(renewNoSurrender.body.error.code).toBe('EXPIRED_LICENSE_NOT_SURRENDERED');

    const renewed = await request(app)
      .post('/api/v1/licenses/renew')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ applicationId: renewAppId, oldLicenseSurrendered: true });
    expect(renewed.status).toBe(201);
    expect(renewed.body.data.issueReason).toBe('renewal');
    expect(renewed.body.data.replacesLicenseId).toBe(activeLocalLicense.id);
    expect(new Date(renewed.body.data.expirationDate).getFullYear()).toBeGreaterThanOrEqual(
      new Date().getFullYear() + 9
    );
  });
});
