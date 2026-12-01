import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { runPhase1Seeds } from '../../src/seeds/index.js';
import { startTestReplicaSet } from '../helpers/mongoReplicaTestHarness.js';

describe('Phase 1 Integration: Auth, Audience Isolation, Refresh Rotation & Staff RBAC', () => {
  let replica;
  let app;

  beforeAll(async () => {
    replica = await startTestReplicaSet();
    await runPhase1Seeds();
    app = createApp();
  }, 40000);

  afterAll(async () => {
    if (replica) {
      await replica.stop();
    }
  });

  it('registers citizen with English name, rejects duplicate NID, rotates refresh tokens, and detects reuse', async () => {
    const agent = request.agent(app);

    const regRes = await agent.post('/api/v1/auth/citizen/register').send({
      nationalId: '29805140101234',
      name: { first: 'Ahmed', second: 'Mohamed', third: 'Hassan', last: 'Ali' },
      dateOfBirth: '1998-05-14',
      gender: 'male',
      address: { governorateCode: '01', city: 'Nasr City', line: '12 Abbas El Akkad St' },
      phone: '01012345678',
      email: 'ahmed.ali@example.com',
      password: 'SafePass99',
    });

    expect(regRes.status).toBe(201);
    expect(regRes.body.success).toBe(true);
    expect(regRes.body.data.accessToken).toBeTruthy();
    expect(regRes.body.data.user.person.nameEn.first).toBe('Ahmed');

    const citizenAccess = regRes.body.data.accessToken;

    // Citizen token must be forbidden on staff endpoints
    const staffBlockRes = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${citizenAccess}`);
    expect(staffBlockRes.status).toBe(403);

    // Duplicate registration with same NID fails with 409
    const dupRes = await request(app).post('/api/v1/auth/citizen/register').send({
      nationalId: '29805140101234',
      name: { first: 'Ahmed', second: 'Mohamed', third: 'Hassan', last: 'Ali' },
      dateOfBirth: '1998-05-14',
      gender: 'male',
      address: { governorateCode: '01', city: 'Nasr City', line: '12 Abbas El Akkad St' },
      phone: '01012345678',
      email: 'ahmed.other@example.com',
      password: 'SafePass99',
    });
    expect(dupRes.status).toBe(409);

    // Capture original refresh cookie before rotating
    const firstCookies = regRes.headers['set-cookie'];

    // First refresh succeeds and rotates cookie
    const refresh1 = await agent
      .post('/api/v1/auth/refresh')
      .set('X-Requested-With', 'dvld-web');
    expect(refresh1.status).toBe(200);
    expect(refresh1.body.data.accessToken).toBeTruthy();

    // Replaying the old (already rotated) cookie triggers reuse detection and revokes family
    const replayRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('X-Requested-With', 'dvld-web')
      .set('Cookie', firstCookies);
    expect(replayRes.status).toBe(401);
    expect(replayRes.body.error.code).toBe('TOKEN_REUSE_DETECTED');

    // Subsequent refresh using the rotated cookie from agent now fails because family was revoked
    const afterRevokeRes = await agent
      .post('/api/v1/auth/refresh')
      .set('X-Requested-With', 'dvld-web');
    expect(afterRevokeRes.status).toBe(401);
  });

  it('enforces mustChangePassword on initial admin, manages roles & staff users, and writes audit logs', async () => {
    const adminAgent = request.agent(app);

    // 1. Login with seeded admin credentials
    const loginRes = await adminAgent.post('/api/v1/auth/staff/login').send({
      username: 'admin',
      password: 'AdminChangeMe123!',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.user.mustChangePassword).toBe(true);

    let adminToken = loginRes.body.data.accessToken;

    // 2. Accessing staff routes before changing temporary password is blocked
    const blockedRes = await adminAgent
      .get('/api/v1/roles')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(blockedRes.status).toBe(403);
    expect(blockedRes.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');

    // 3. Change temporary password (must not contain username 'admin')
    const changeRes = await adminAgent
      .post('/api/v1/auth/password/change')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        currentPassword: 'AdminChangeMe123!',
        newPassword: 'DvldSecureVault#2026',
      });
    expect(changeRes.status).toBe(200);

    // 4. Re-login with new password
    const reloginRes = await adminAgent.post('/api/v1/auth/staff/login').send({
      username: 'admin',
      password: 'DvldSecureVault#2026',
    });
    expect(reloginRes.status).toBe(200);
    expect(reloginRes.body.data.user.mustChangePassword).toBe(false);
    adminToken = reloginRes.body.data.accessToken;

    // 5. Create a custom role
    const roleRes = await adminAgent
      .post('/api/v1/roles')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'qa_viewer',
        name: { ar: 'مراقب جودة', en: 'QA Viewer' },
        permissions: ['dashboard.view', 'people.view'],
      });
    expect(roleRes.status).toBe(201);
    const customRoleId = roleRes.body.data.id;

    // 6. Create a Person record and link a new Staff User to it
    const personRes = await adminAgent
      .post('/api/v1/people')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nationalId: '29503100201129',
        name: { first: 'سارة', second: 'طارق', third: 'محمود', last: 'سالم' },
        dateOfBirth: '1995-03-10',
        gender: 'female',
        address: { governorateCode: '02', city: 'سموحة', line: '5 شارع فوزي معاذ' },
        phone: '01298765432',
        email: 'sara.tarek@dvld.gov.eg',
      });
    expect(personRes.status).toBe(201);

    const userRes = await adminAgent
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        personId: personRes.body.data.id,
        username: 'sara.qa',
        temporaryPassword: 'TempStaffPass#2026',
        roleIds: [customRoleId],
      });
    expect(userRes.status).toBe(201);
    const staffUserId = userRes.body.data.id;

    // 7. Deactivate (freeze) the user and verify login fails
    const freezeRes = await adminAgent
      .post(`/api/v1/users/${staffUserId}/deactivate`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(freezeRes.status).toBe(200);

    const frozenLoginRes = await request(app).post('/api/v1/auth/staff/login').send({
      username: 'sara.qa',
      password: 'TempStaffPass#2026',
    });
    expect(frozenLoginRes.status).toBe(403);
    expect(frozenLoginRes.body.error.code).toBe('ACCOUNT_INACTIVE');

    // 8. Audit logs recorded the mutations
    const auditRes = await adminAgent
      .get('/api/v1/audit-logs?action=user.deactivated')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.data.length).toBeGreaterThanOrEqual(1);
  });
});
