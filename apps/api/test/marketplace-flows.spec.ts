import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { UserRole, WorkMode } from '@marketplace/shared';

describe('Aşama 4-6: Hizmet İlanı, Proje/Teklif ve Hizmet Talebi/Eşleştirme', () => {
  let app: INestApplication;
  let adminToken: string;
  let customerToken: string;
  let freelancerToken: string;
  let categoryId: string;

  beforeAll(async () => {
    process.env.PGLITE_DATA_DIR = 'memory://';
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();

    const jwt = app.get(JwtService);
    const secret = process.env.JWT_SECRET || 'dev-super-secret-change-in-production-min-32-chars';
    adminToken = await jwt.signAsync(
      { sub: '00000000-0000-0000-0000-000000000001', email: 'admin@test.com', roles: [UserRole.SUPER_ADMIN] },
      { secret },
    );

    // Müşteri kaydı
    const cRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'musteri@test.com',
        password: 'Password123!',
        firstName: 'Can',
        lastName: 'Demir',
        username: 'can_demir',
        roles: [UserRole.CUSTOMER],
      });
    customerToken = cRes.body.data.accessToken;

    // Freelancer kaydı (Mardin / Midyat bölgesinde hizmet veren)
    const fRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'usta@test.com',
        password: 'Password123!',
        firstName: 'Murat',
        lastName: 'Kaya',
        username: 'murat_usta',
        roles: [UserRole.FREELANCER],
      });
    freelancerToken = fRes.body.data.accessToken;

    await request(app.getHttpServer())
      .patch('/api/v1/profiles/me')
      .set('Authorization', `Bearer ${freelancerToken}`)
      .send({
        city: 'Mardin',
        district: 'Midyat',
        workMode: WorkMode.ONSITE,
        serviceAreas: [{ city: 'Mardin', districts: ['Midyat', 'Nusaybin'] }],
      });

    // Kategori oluşturma
    const catRes = await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Klima & Tesisat', slug: 'klima-tesisat', categoryType: 'PHYSICAL' });
    categoryId = catRes.body.data.id;
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('Aşama 4: Freelancer hizmet ilanı oluşturabilmeli, admin onaylayınca yayına çıkmalı', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${freelancerToken}`)
      .send({
        categoryId,
        title: 'Profesyonel Klima Montajı',
        description: 'Tüm marka split klimalar için garantili montaj.',
        workMode: WorkMode.ONSITE,
        city: 'Mardin',
        packages: [
          { tier: 'BASIC', title: 'Standart Montaj', description: 'İç ve dış ünite montajı', price: '2000.00', deliveryDays: 1 },
          { tier: 'PREMIUM', title: 'Bakır Borulu Montaj', description: '5m bakır boru dahil', price: '3500.00', deliveryDays: 1 },
        ],
      })
      .expect(201);

    const serviceId = createRes.body.data.id;
    expect(createRes.body.data.status).toBe('PENDING_REVIEW');

    await request(app.getHttpServer())
      .patch(`/api/v1/services/${serviceId}/moderate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'ACTIVE' })
      .expect(200);

    const listRes = await request(app.getHttpServer())
      .get('/api/v1/services?q=Klima')
      .expect(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.data[0].packages).toHaveLength(2);

    // İlan düzenleme (PATCH /services/:id) ve ek hizmet (extras) ekleme
    const patchRes = await request(app.getHttpServer())
      .patch(`/api/v1/services/${serviceId}`)
      .set('Authorization', `Bearer ${freelancerToken}`)
      .send({
        title: 'Profesyonel Klima Montajı (Garantili)',
        extras: [{ key: 'fast_delivery', title: 'Ek Hızlı Teslimat (24 Saat)', price: '500.00' }],
        packages: [
          { tier: 'BASIC', title: 'Standart Montaj', description: 'İç ve dış ünite montajı', price: '2100.00', deliveryDays: 1 },
        ],
      })
      .expect(200);
    expect(patchRes.body.data.title).toBe('Profesyonel Klima Montajı (Garantili)');
    expect(patchRes.body.data.extras).toHaveLength(1);

    const basicPkgId = patchRes.body.data.packages[0].id;
    const orderWithExtraRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        purchaseModel: 'SERVICE_PACKAGE',
        sourceId: basicPkgId,
        selectedExtraKeys: ['fast_delivery'],
      })
      .expect(201);
    expect(Number(orderWithExtraRes.body.data.grossAmount)).toBe(2600);
    expect(orderWithExtraRes.body.data.selectedExtras).toHaveLength(1);

    // Favorilere ekle & listele
    const favRes = await request(app.getHttpServer())
      .post(`/api/v1/services/${serviceId}/favorite`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(201);
    expect(favRes.body.data.favorited).toBe(true);

    const favListRes = await request(app.getHttpServer())
      .get('/api/v1/services/favorites/me')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(favListRes.body.data).toHaveLength(1);

    // Duraklat ve tekrar yayına al
    const pauseRes = await request(app.getHttpServer())
      .patch(`/api/v1/services/${serviceId}/pause`)
      .set('Authorization', `Bearer ${freelancerToken}`)
      .expect(200);
    expect(pauseRes.body.data.status).toBe('PAUSED');

    const resumeRes = await request(app.getHttpServer())
      .patch(`/api/v1/services/${serviceId}/resume`)
      .set('Authorization', `Bearer ${freelancerToken}`)
      .expect(200);
    expect(resumeRes.body.data.status).toBe('ACTIVE');
  });

  it('Aşama 5: Müşteri proje açabilmeli, freelancer teklif verip müşteri kabul edebilmeli ve kredi düşmeli', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/subscriptions/subscribe')
      .set('Authorization', `Bearer ${freelancerToken}`)
      .send({ planCode: 'PRO' })
      .expect(201);

    const subBeforeRes = await request(app.getHttpServer())
      .get('/api/v1/subscriptions/me')
      .set('Authorization', `Bearer ${freelancerToken}`)
      .expect(200);
    const creditsBefore = subBeforeRes.body.data.subscription.remainingCredits;

    const projRes = await request(app.getHttpServer())
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        categoryId,
        title: 'Ofis Klima Sistemi Kurulumu',
        description: '3 katlı ofis için VRF klima sistemi kurulumu.',
        budgetMin: '25000.00',
        budgetMax: '40000.00',
      })
      .expect(201);

    const projectId = projRes.body.data.id;

    const propRes = await request(app.getHttpServer())
      .post(`/api/v1/projects/${projectId}/proposals`)
      .set('Authorization', `Bearer ${freelancerToken}`)
      .send({
        price: '32000.00',
        deliveryDays: 5,
        coverLetter: '10 yıllık VRF kurulum tecrübem var.',
      })
      .expect(201);

    const subAfterRes = await request(app.getHttpServer())
      .get('/api/v1/subscriptions/me')
      .set('Authorization', `Bearer ${freelancerToken}`)
      .expect(200);
    expect(subAfterRes.body.data.subscription.remainingCredits).toBe(creditsBefore - 1);

    const acceptRes = await request(app.getHttpServer())
      .post(`/api/v1/projects/${projectId}/proposals/${propRes.body.data.id}/accept`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(201);

    expect(acceptRes.body.data.acceptedProposal.status).toBe('ACCEPTED');
  });

  it('Aşama 6: Armut tarzı talepte Mardin/Midyat ustasına İstanbul talebi gitmemeli, Midyat talebi gitmeli', async () => {
    const istReq = await request(app.getHttpServer())
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        categoryId,
        title: 'İstanbul Kadıköy Klima Bakımı',
        description: 'Klima su akıtıyor.',
        city: 'İstanbul',
        district: 'Kadıköy',
      })
      .expect(201);
    expect(istReq.body.data.matchedCount).toBe(0);

    const midyatReq = await request(app.getHttpServer())
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        categoryId,
        title: 'Midyat Klima Montajı',
        description: '12000 BTU klima montajı.',
        city: 'Mardin',
        district: 'Midyat',
      })
      .expect(201);
    expect(midyatReq.body.data.matchedCount).toBe(1);

    const quoteRes = await request(app.getHttpServer())
      .post(`/api/v1/requests/${midyatReq.body.data.request.id}/quote`)
      .set('Authorization', `Bearer ${freelancerToken}`)
      .send({
        quotedPrice: '2200.00',
        estimatedDays: 1,
        message: 'Yarın öğleden sonra montajı yapabilirim.',
      })
      .expect(201);

    const selectRes = await request(app.getHttpServer())
      .post(`/api/v1/requests/${midyatReq.body.data.request.id}/matches/${quoteRes.body.data.id}/select`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(201);

    expect(selectRes.body.data.acceptedMatch.status).toBe('ACCEPTED');
  });
});
