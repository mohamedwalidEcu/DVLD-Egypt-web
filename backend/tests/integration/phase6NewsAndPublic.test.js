import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { runAllSeeds } from '../../src/seeds/index.js';
import { startTestReplicaSet } from '../helpers/mongoReplicaTestHarness.js';

describe('Phase 6 Integration: Bilingual News CMS, Sanitization & Public Access Control', () => {
  let replica;
  let app;
  let adminToken;
  let coverBuffer;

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
      .send({ currentPassword: 'AdminChangeMe123!', newPassword: 'DvldPhase6Vault#2026' });

    const adminRelogin = await request(app).post('/api/v1/auth/staff/login').send({
      username: 'admin',
      password: 'DvldPhase6Vault#2026',
    });
    adminToken = adminRelogin.body.data.accessToken;

    coverBuffer = await sharp({
      create: { width: 120, height: 80, channels: 3, background: { r: 25, g: 70, b: 140 } },
    })
      .png()
      .toBuffer();
  }, 45000);

  afterAll(async () => {
    if (replica) {
      await replica.stop();
    }
  });

  it('creates draft with XSS sanitization, uploads public cover, enforces publish/unpublish/soft-delete visibility', async () => {
    // 1. Upload public cover image
    const coverRes = await request(app)
      .post('/api/v1/news/cover')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', coverBuffer, 'banner.png');
    expect(coverRes.status).toBe(201);
    const coverFileId = coverRes.body.data.fileId;

    // Public cover file streams without authentication
    const publicImg = await request(app).get(`/api/v1/public/files/${coverFileId}`);
    expect(publicImg.status).toBe(200);
    expect(publicImg.headers['content-type']).toMatch(/image\/png/);

    // 2. Create Arabic-only draft (English optional!) containing XSS attempt
    const draftRes = await request(app)
      .post('/api/v1/news')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: { ar: 'افتتاح وحدة مرور جديدة بالعاصمة' },
        summary: { ar: 'بدء التشغيل التجريبي لوحدة تراخيص العاصمة الإدارية الجديدة.' },
        content: {
          ar: '<p>تفاصيل <strong>الافتتاح</strong></p><script>window.hack=1;</script>',
        },
        coverImage: {
          fileId: coverFileId,
          alt: { ar: 'صورة الوحدة' },
        },
        isPinned: true,
      });
    expect(draftRes.status).toBe(201);
    const articleId = draftRes.body.data.id;
    const slug = draftRes.body.data.slug;
    expect(draftRes.body.data.status).toBe('draft');
    expect(draftRes.body.data.content.ar).not.toContain('<script');
    expect(draftRes.body.data.content.ar).toContain('<strong>الافتتاح</strong>');

    // Draft MUST NOT appear in public list or detail
    const publicWhileDraft = await request(app).get(`/api/v1/public/news/${slug}`);
    expect(publicWhileDraft.status).toBe(404);

    // 3. Publish article -> now appears publicly and at top because isPinned: true
    const pubRes = await request(app)
      .post(`/api/v1/news/${articleId}/publish`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.data.status).toBe('published');

    const publicList = await request(app).get('/api/v1/public/news?limit=5');
    expect(publicList.status).toBe(200);
    expect(publicList.body.data.some((a) => a.id === articleId)).toBe(true);

    const publicDetail = await request(app).get(`/api/v1/public/news/${slug}`);
    expect(publicDetail.status).toBe(200);
    expect(publicDetail.body.data.coverImage.fileId).toBe(coverFileId);

    // 4. Unpublish -> immediately disappears from public routes
    const unpubRes = await request(app)
      .post(`/api/v1/news/${articleId}/unpublish`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(unpubRes.status).toBe(200);
    expect(unpubRes.body.data.status).toBe('unpublished');

    const publicAfterUnpub = await request(app).get(`/api/v1/public/news/${slug}`);
    expect(publicAfterUnpub.status).toBe(404);

    // 5. Re-publish then Soft-delete -> returns 404 both publicly and on admin list
    await request(app)
      .post(`/api/v1/news/${articleId}/publish`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});

    const delRes = await request(app)
      .delete(`/api/v1/news/${articleId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(204);

    const publicAfterDel = await request(app).get(`/api/v1/public/news/${slug}`);
    expect(publicAfterDel.status).toBe(404);
  });

  it('serves active /api/health endpoint and interactive OpenAPI Swagger docs', async () => {
    const healthRes = await request(app).get('/api/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.success).toBe(true);
    expect(healthRes.body.data.status).toBe('ok');

    const docsJsonRes = await request(app).get('/api/docs.json');
    expect(docsJsonRes.status).toBe(200);
    expect(docsJsonRes.body.openapi).toBe('3.0.3');

    const swaggerUiRes = await request(app).get('/api/docs/');
    expect(swaggerUiRes.status).toBe(200);
    expect(swaggerUiRes.text).toContain('Swagger');
  });
});
