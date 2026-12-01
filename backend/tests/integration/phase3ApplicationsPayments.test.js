import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { runAllSeeds } from '../../src/seeds/index.js';
import { startTestReplicaSet } from '../helpers/mongoReplicaTestHarness.js';

describe('Phase 3 Integration: Applications Engine, Eligibility, EGP Payments & Review', () => {
  let replica;
  let app;
  let adminToken;
  let citizen1Token;
  let citizen2Token;
  let class1Id;
  let class2Id;
  let class3Id;
  let docNidId;
  let docTrainId;

  beforeAll(async () => {
    replica = await startTestReplicaSet();
    await runAllSeeds();
    app = createApp();

    // Admin setup
    const adminLogin = await request(app).post('/api/v1/auth/staff/login').send({
      username: 'admin',
      password: 'AdminChangeMe123!',
    });
    await request(app)
      .post('/api/v1/auth/password/change')
      .set('Authorization', `Bearer ${adminLogin.body.data.accessToken}`)
      .send({ currentPassword: 'AdminChangeMe123!', newPassword: 'DvldPhase3Vault#2026' });

    const adminRelogin = await request(app).post('/api/v1/auth/staff/login').send({
      username: 'admin',
      password: 'DvldPhase3Vault#2026',
    });
    adminToken = adminRelogin.body.data.accessToken;

    // Fetch license classes
    const classesRes = await request(app).get('/api/v1/public/license-classes');
    class1Id = classesRes.body.data.find((c) => c.code === 1).id;
    class2Id = classesRes.body.data.find((c) => c.code === 2).id;
    class3Id = classesRes.body.data.find((c) => c.code === 3).id;

    // Register 19-year-old Citizen 1 (DOB 2007-05-10, Cairo, Male -> digit 13 odd '1')
    const reg1 = await request(app).post('/api/v1/auth/citizen/register').send({
      nationalId: '30705100101214',
      name: { first: 'كريم', second: 'طارق', third: 'محمود', last: 'فهمي' },
      dateOfBirth: '2007-05-10',
      gender: 'male',
      address: { governorateCode: '01', city: 'الشروق', line: 'حي الشباب' },
      phone: '01011223344',
      email: 'karim.tarek@example.com',
      password: 'CitizenPass99',
    });
    citizen1Token = reg1.body.data.accessToken;

    // Register Citizen 2 for cross-tenant isolation checks
    const reg2 = await request(app).post('/api/v1/auth/citizen/register').send({
      nationalId: '29501010101234',
      name: { first: 'Omar', second: 'Khaled', third: 'Saad', last: 'Zaki' },
      dateOfBirth: '1995-01-01',
      gender: 'male',
      address: { governorateCode: '01', city: 'Zamalek', line: '15 Brazil St' },
      phone: '01122334455',
      email: 'omar.zaki@example.com',
      password: 'CitizenPass99',
    });
    citizen2Token = reg2.body.data.accessToken;

    // Upload required documents for Citizen 1
    const samplePng = await sharp({
      create: { width: 20, height: 20, channels: 3, background: { r: 20, g: 80, b: 140 } },
    })
      .png()
      .toBuffer();

    const up1 = await request(app)
      .post('/api/v1/me/documents')
      .set('Authorization', `Bearer ${citizen1Token}`)
      .field('type', 'national_id_copy')
      .attach('file', samplePng, 'nid.png');
    docNidId = up1.body.data.id;

    const up2 = await request(app)
      .post('/api/v1/me/documents')
      .set('Authorization', `Bearer ${citizen1Token}`)
      .field('type', 'training_certificate')
      .attach('file', samplePng, 'train.png');
    docTrainId = up2.body.data.id;
  }, 40000);

  afterAll(async () => {
    if (replica) {
      await replica.stop();
    }
  });

  it('enforces eligibility age, required docs, idempotency, multi-class concurrency, EGP checkout, and staff review', async () => {
    // 1. 19yo Citizen 1 fails eligibility for Class 2 (min age 21), passes Class 3 (min age 18)
    const eligClass2 = await request(app)
      .post('/api/v1/me/eligibility')
      .set('Authorization', `Bearer ${citizen1Token}`)
      .send({ type: 'NEW_LOCAL_LICENSE', licenseClassId: class2Id });
    expect(eligClass2.status).toBe(200);
    expect(eligClass2.body.data.eligible).toBe(false);
    expect(eligClass2.body.data.reasons[0].code).toBe('AGE_BELOW_MINIMUM');

    const eligClass3 = await request(app)
      .post('/api/v1/me/eligibility')
      .set('Authorization', `Bearer ${citizen1Token}`)
      .send({ type: 'NEW_LOCAL_LICENSE', licenseClassId: class3Id });
    expect(eligClass3.status).toBe(200);
    expect(eligClass3.body.data.eligible).toBe(true);
    expect(eligClass3.body.data.estimatedFees.applicationFeePiasters).toBe(25000);

    // 2. Submitting without required documents fails
    const missingDocsRes = await request(app)
      .post('/api/v1/me/applications')
      .set('Authorization', `Bearer ${citizen1Token}`)
      .set('Idempotency-Key', 'idem-app-missing-docs')
      .send({ type: 'NEW_LOCAL_LICENSE', licenseClassId: class3Id, documentIds: [] });
    expect(missingDocsRes.status).toBe(422);
    expect(missingDocsRes.body.error.code).toBe('DOCUMENTS_MISSING');

    // 3. Submit Class 3 with docs + Idempotency-Key
    const submitPayload = {
      type: 'NEW_LOCAL_LICENSE',
      licenseClassId: class3Id,
      documentIds: [docNidId, docTrainId],
    };
    const subRes = await request(app)
      .post('/api/v1/me/applications')
      .set('Authorization', `Bearer ${citizen1Token}`)
      .set('Idempotency-Key', 'idem-app-class3-001')
      .send(submitPayload);

    expect(subRes.status).toBe(201);
    expect(subRes.body.data.application.status).toBe('pending_payment');
    expect(subRes.body.data.application.fees.applicationFeePiasters).toBe(25000);
    expect(subRes.body.data.pendingPaymentId).toBeTruthy();

    const app3Id = subRes.body.data.application.id;
    const pay3Id = subRes.body.data.pendingPaymentId;

    // Idempotent retry returns exact cached response
    const retryRes = await request(app)
      .post('/api/v1/me/applications')
      .set('Authorization', `Bearer ${citizen1Token}`)
      .set('Idempotency-Key', 'idem-app-class3-001')
      .send(submitPayload);
    expect(retryRes.status).toBe(201);
    expect(retryRes.body.data.application.id).toBe(app3Id);

    // Same Idempotency-Key with different payload -> 409 IDEMPOTENCY_CONFLICT
    const conflictRes = await request(app)
      .post('/api/v1/me/applications')
      .set('Authorization', `Bearer ${citizen1Token}`)
      .set('Idempotency-Key', 'idem-app-class3-001')
      .send({ ...submitPayload, licenseClassId: class1Id });
    expect(conflictRes.status).toBe(409);

    // 4. Duplicate open application for SAME Class 3 -> 409 DUPLICATE_OPEN_APPLICATION
    const dupSameClass = await request(app)
      .post('/api/v1/me/applications')
      .set('Authorization', `Bearer ${citizen1Token}`)
      .set('Idempotency-Key', 'idem-app-class3-dup')
      .send(submitPayload);
    expect(dupSameClass.status).toBe(409);
    expect(dupSameClass.body.error.code).toBe('DUPLICATE_OPEN_APPLICATION');

    // Concurrent application for DIFFERENT Class 1 succeeds (Approved D-08)
    const subClass1 = await request(app)
      .post('/api/v1/me/applications')
      .set('Authorization', `Bearer ${citizen1Token}`)
      .set('Idempotency-Key', 'idem-app-class1-001')
      .send({ ...submitPayload, licenseClassId: class1Id });
    expect(subClass1.status).toBe(201);

    // 5. Cross-tenant isolation: Citizen 2 gets 404 on Citizen 1's application & payment
    const foreignApp = await request(app)
      .get(`/api/v1/me/applications/${app3Id}`)
      .set('Authorization', `Bearer ${citizen2Token}`);
    expect(foreignApp.status).toBe(404);

    const foreignPay = await request(app)
      .get(`/api/v1/me/payments/${pay3Id}`)
      .set('Authorization', `Bearer ${citizen2Token}`);
    expect(foreignPay.status).toBe(404);

    // 6. Simulated EGP Checkout confirms payment and moves application to 'submitted'
    const simRes = await request(app)
      .post(`/api/v1/me/payments/${pay3Id}/simulate`)
      .set('Authorization', `Bearer ${citizen1Token}`)
      .send({ outcome: 'paid' });
    expect(simRes.status).toBe(200);
    expect(simRes.body.data.status).toBe('paid');
    expect(simRes.body.data.currency).toBe('EGP');

    const afterPayApp = await request(app)
      .get(`/api/v1/me/applications/${app3Id}`)
      .set('Authorization', `Bearer ${citizen1Token}`);
    expect(afterPayApp.body.data.status).toBe('submitted');
    expect(afterPayApp.body.data.fees.paidApplicationFeePiasters).toBe(25000);

    // 7. Staff approves Class 3 application -> 'in_progress'
    const approveRes = await request(app)
      .post(`/api/v1/applications/${app3Id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe('in_progress');

    // 8. Staff collects cash for Class 1 application, then rejects it with reason (freeing activeKey)
    const app1Id = subClass1.body.data.application.id;
    const cashRes = await request(app)
      .post('/api/v1/payments/cash')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ applicationId: app1Id, purpose: 'application_fee' });
    expect(cashRes.status).toBe(201);
    expect(cashRes.body.data.method).toBe('cash');

    const rejectRes = await request(app)
      .post(`/api/v1/applications/${app1Id}/reject`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'شهادة التدريب غير معتمدة لهذه الفئة' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.status).toBe('rejected');
    expect(rejectRes.body.data.originalStatus).toBe('Cancelled');

    // Citizen can now re-apply for Class 1 after rejection freed activeKey
    const reapplyClass1 = await request(app)
      .post('/api/v1/me/applications')
      .set('Authorization', `Bearer ${citizen1Token}`)
      .set('Idempotency-Key', 'idem-app-class1-reapply')
      .send({ ...submitPayload, licenseClassId: class1Id });
    expect(reapplyClass1.status).toBe(201);
  });

  it('prevents staff self-processing on their own citizen application', async () => {
    // Admin person registers a citizen account using admin's seeded NID (29001010100011)
    const adminCitizenReg = await request(app).post('/api/v1/auth/citizen/register').send({
      nationalId: '29001010100011',
      name: { first: 'مدير', second: 'النظام', third: 'الرئيسي', last: 'للإدارة' },
      dateOfBirth: '1990-01-01',
      gender: 'male',
      address: { governorateCode: '01', city: 'القاهرة', line: 'مقر الإدارة' },
      phone: '01000000001',
      email: 'admin.citizen@dvld.gov.eg',
      password: 'CitizenPass99',
    });
    expect(adminCitizenReg.status).toBe(201);

    const adminPersonId = adminCitizenReg.body.data.user.person.id;

    // Counter submission for admin's person
    const counterApp = await request(app)
      .post('/api/v1/applications')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        applicantPersonId: adminPersonId,
        type: 'NEW_LOCAL_LICENSE',
        licenseClassId: class3Id,
        collectCashNow: true,
      });
    expect(counterApp.status).toBe(201);

    // Admin attempting to approve their own application is blocked
    const selfApprove = await request(app)
      .post(`/api/v1/applications/${counterApp.body.data.application.id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(selfApprove.status).toBe(403);
    expect(selfApprove.body.error.code).toBe('SELF_PROCESSING_FORBIDDEN');
  });
});
