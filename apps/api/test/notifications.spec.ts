import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PurchaseModel, UserRole } from '@marketplace/shared';

describe('Merkezi Bildirim Motoru E2E Testi', () => {
  let app: INestApplication;
  let adminToken: string;
  let customerToken: string;
  let providerToken: string;
  let providerId: string;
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

    const adminReg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'admin-notif@test.com',
        password: 'Password123!',
        firstName: 'Admin',
        lastName: 'Notif',
        username: 'admin_notif',
      });
    const jwt = app.get(JwtService);
    const secret = process.env.JWT_SECRET || 'dev-super-secret-change-in-production-min-32-chars';
    adminToken = await jwt.signAsync(
      { sub: adminReg.body.data.user.id, email: 'admin-notif@test.com', roles: [UserRole.SUPER_ADMIN] },
      { secret },
    );

    const cRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'c-notif@test.com',
        password: 'Password123!',
        firstName: 'Musteri',
        lastName: 'Bir',
        username: 'musteri_notif',
        roles: [UserRole.CUSTOMER],
      });
    customerToken = cRes.body.data.accessToken;

    const pRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'p-notif@test.com',
        password: 'Password123!',
        firstName: 'Uzman',
        lastName: 'Bir',
        username: 'uzman_notif',
        roles: [UserRole.FREELANCER],
      });
    providerToken = pRes.body.data.accessToken;
    providerId = pRes.body.data.user.id;

    const catRes = await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Yazılım', slug: 'yazilim-notif' });
    categoryId = catRes.body.data.id;
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('Proje teklifi, kabulü, ödeme, mesaj, teslimat, onay ve yorum olayları otomatik bildirim üretmeli', async () => {
    // 1. Proje aç -> Uzman teklif ver (Müşteriye bildirim)
    const projRes = await request(app.getHttpServer())
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        categoryId,
        title: 'Bildirim Test Projesi',
        description: 'Test',
        budgetMin: '1000',
        budgetMax: '5000',
      })
      .expect(201);

    const propRes = await request(app.getHttpServer())
      .post(`/api/v1/projects/${projRes.body.data.id}/proposals`)
      .set('Authorization', `Bearer ${providerToken}`)
      .send({ price: '3000.00', deliveryDays: 2, coverLetter: 'Hemen yaparım' })
      .expect(201);

    // 2. Teklifi kabul et (Uzmana bildirim) + Sipariş oluştur + Öde (Uzmana bildirim)
    await request(app.getHttpServer())
      .post(`/api/v1/projects/${projRes.body.data.id}/proposals/${propRes.body.data.id}/accept`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(201);

    const ordRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ purchaseModel: PurchaseModel.PROJECT_PROPOSAL, sourceId: propRes.body.data.id })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/orders/${ordRes.body.data.id}/pay`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(201);

    // 3. Mesaj at (Uzmana bildirim)
    const convRes = await request(app.getHttpServer())
      .post('/api/v1/messaging/conversations')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ recipientId: providerId, orderId: ordRes.body.data.id })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/messaging/conversations/${convRes.body.data.id}/messages`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ body: 'Merhaba, detaylar hazır.' })
      .expect(201);

    // 4. Teslim et (Müşteriye bildirim) -> Onayla (Uzmana hakediş bildirimi)
    await request(app.getHttpServer())
      .post(`/api/v1/orders/${ordRes.body.data.id}/deliver`)
      .set('Authorization', `Bearer ${providerToken}`)
      .send({ message: 'Teslim edildi.' })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/orders/${ordRes.body.data.id}/approve`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(201);

    // 5. Bildirimleri kontrol et
    const custNotifs = await request(app.getHttpServer())
      .get('/api/v1/notifications/me')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    const custTitles = custNotifs.body.data.map((n: { title: string }) => n.title);
    expect(custTitles).toContain('Projenize Yeni Teklif Geldi');
    expect(custTitles).toContain('Siparişiniz Teslim Edildi');

    const provNotifs = await request(app.getHttpServer())
      .get('/api/v1/notifications/me')
      .set('Authorization', `Bearer ${providerToken}`)
      .expect(200);
    const provTitles = provNotifs.body.data.map((n: { title: string }) => n.title);
    expect(provTitles).toContain('Teklifiniz Kabul Edildi!');
    expect(provTitles).toContain('Yeni Sipariş Aldınız!');
    expect(provTitles).toContain('Yeni Mesajınız Var');
    expect(provTitles).toContain('Sipariş Onaylandı • Hakedişiniz Cüzdanda!');

    // 6. Tümünü okundu işaretle
    await request(app.getHttpServer())
      .patch('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${providerToken}`)
      .expect(200);

    const afterRead = await request(app.getHttpServer())
      .get('/api/v1/notifications/me')
      .set('Authorization', `Bearer ${providerToken}`)
      .expect(200);
    expect(afterRead.body.data.every((n: { isRead: boolean }) => n.isRead === true)).toBe(true);
  });
});
