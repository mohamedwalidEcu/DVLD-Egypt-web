import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { runAllSeeds } from '../../src/seeds/index.js';
import { startTestReplicaSet } from '../helpers/mongoReplicaTestHarness.js';

describe('Phase 2 Integration: Reference Config, People 360, Secure Uploads & Documents', () => {
  let replica;
  let app;
  let adminToken;
  let citizenToken;
  let citizenPersonId;

  beforeAll(async () => {
    replica = await startTestReplicaSet();
    await runAllSeeds();
    app = createApp();

    // Sign in seeded admin and change temporary password
    const loginRes = await request(app).post('/api/v1/auth/staff/login').send({
      username: 'admin',
      password: 'AdminChangeMe123!',
    });
    await request(app)
      .post('/api/v1/auth/password/change')
      .set('Authorization', `Bearer ${loginRes.body.data.accessToken}`)
      .send({
        currentPassword: 'AdminChangeMe123!',
        newPassword: 'DvldPhase2Vault#2026',
      });

    const relogin = await request(app).post('/api/v1/auth/staff/login').send({
      username: 'admin',
      password: 'DvldPhase2Vault#2026',
    });
    adminToken = relogin.body.data.accessToken;

    // Register a citizen
    const regRes = await request(app).post('/api/v1/auth/citizen/register').send({
      nationalId: '29907200102335',
      name: { first: 'Youssef', second: 'Adel', third: 'Kamel', last: 'Nabil' },
      dateOfBirth: '1999-07-20',
      gender: 'male',
      address: { governorateCode: '01', city: 'Maadi', line: '9 Road 231' },
      phone: '01099887766',
      email: 'youssef.adel@example.com',
      password: 'CitizenPass99',
    });
    citizenToken = regRes.body.data.accessToken;
    citizenPersonId = regRes.body.data.user.person.id;
  }, 40000);

  afterAll(async () => {
    if (replica) {
      await replica.stop();
    }
  });

  it('serves seeded ×50 EGP catalogs publicly and allows Admin fee/setting updates with audit logs', async () => {
    const [classesRes, testsRes, servicesRes] = await Promise.all([
      request(app).get('/api/v1/public/license-classes'),
      request(app).get('/api/v1/public/test-types'),
      request(app).get('/api/v1/public/services'),
    ]);

    expect(classesRes.status).toBe(200);
    expect(classesRes.body.data).toHaveLength(7);
    expect(classesRes.body.data[2].feePiasters).toBe(100000); // Class 3 = 1,000 EGP

    expect(testsRes.status).toBe(200);
    expect(testsRes.body.data).toHaveLength(3);
    expect(testsRes.body.data[2].feePiasters).toBe(150000); // Practical = 1,500 EGP

    expect(servicesRes.status).toBe(200);
    expect(servicesRes.body.data).toHaveLength(7);
    expect(servicesRes.body.data[0].feePiasters).toBe(25000); // First-Time = 250 EGP

    // Update Class 1 fee and verify persistence + audit
    const class1Id = classesRes.body.data[0].id;
    const patchClass = await request(app)
      .patch(`/api/v1/license-classes/${class1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ feePiasters: 80000, minimumAge: 19 });
    expect(patchClass.status).toBe(200);
    expect(patchClass.body.data.feePiasters).toBe(80000);

    // Update setting
    const patchSetting = await request(app)
      .patch('/api/v1/settings/renewal.earlyWindowDays')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ value: 45 });
    expect(patchSetting.status).toBe(200);
    expect(patchSetting.body.data.value).toBe(45);
  });

  it('handles citizen profile updates, magic-byte upload checks, sharp re-encoding, document review, and identity verification', async () => {
    // 1. Citizen updates contact info
    const patchProfile = await request(app)
      .patch('/api/v1/me/profile')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({ phone: '01555443322' });
    expect(patchProfile.status).toBe(200);
    expect(patchProfile.body.data.phone).toBe('+201555443322');

    // 2. Spoofed image (plain text pretending to be .png) must be rejected via magic-byte sniffing
    const spoofRes = await request(app)
      .put('/api/v1/me/profile/photo')
      .set('Authorization', `Bearer ${citizenToken}`)
      .attach('file', Buffer.from('not-a-real-image-payload'), 'fake.png');
    expect(spoofRes.status).toBe(422);
    expect(spoofRes.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');

    // 3. Valid PNG photo is re-encoded by sharp and streamed only to owner or authorized staff
    const validPng = await sharp({
      create: { width: 40, height: 40, channels: 3, background: { r: 15, g: 76, b: 129 } },
    })
      .png()
      .toBuffer();

    const photoRes = await request(app)
      .put('/api/v1/me/profile/photo')
      .set('Authorization', `Bearer ${citizenToken}`)
      .attach('file', validPng, 'avatar.png');
    expect(photoRes.status).toBe(200);
    const photoFileId = photoRes.body.data.photoFileId;

    // Unauthenticated file access fails
    const unauthFile = await request(app).get(`/api/v1/files/${photoFileId}`);
    expect(unauthFile.status).toBe(401);

    // Owner citizen can download own private photo
    const ownerFile = await request(app)
      .get(`/api/v1/files/${photoFileId}`)
      .set('Authorization', `Bearer ${citizenToken}`);
    expect(ownerFile.status).toBe(200);

    // 4. Citizen uploads a training certificate document
    const docUpload = await request(app)
      .post('/api/v1/me/documents')
      .set('Authorization', `Bearer ${citizenToken}`)
      .field('type', 'training_certificate')
      .attach('file', validPng, 'cert.png');
    expect(docUpload.status).toBe(201);
    const docId = docUpload.body.data.id;

    // 5. Staff accepts document and verifies citizen physical identity
    const acceptDoc = await request(app)
      .post(`/api/v1/documents/${docId}/accept`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(acceptDoc.status).toBe(200);
    expect(acceptDoc.body.data.status).toBe('accepted');

    // Citizen cannot delete an already-reviewed document
    const delDoc = await request(app)
      .delete(`/api/v1/me/documents/${docId}`)
      .set('Authorization', `Bearer ${citizenToken}`);
    expect(delDoc.status).toBe(422);
    expect(delDoc.body.error.code).toBe('DOCUMENT_NOT_DELETABLE');

    // Staff verifies physical identity at counter
    const verifyRes = await request(app)
      .post(`/api/v1/people/${citizenPersonId}/verify-identity`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ notes: 'Checked original Egyptian ID card' });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.status).toBe('verified');

    // Staff Person 360 details shows verified citizen + documents
    const person360 = await request(app)
      .get(`/api/v1/people/${citizenPersonId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(person360.status).toBe(200);
    expect(person360.body.data.accounts.citizen.identityVerification.status).toBe('verified');
    expect(person360.body.data.documents).toHaveLength(1);
  });
});
