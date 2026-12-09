import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { OrderStatus, PurchaseModel, UserRole } from '@marketplace/shared';

describe('Aşama 7-10: Ortak Sipariş, Mesajlaşma, Finans Defteri ve Değerlendirme', () => {
  let app: INestApplication;
  let adminToken: string;
  let customerToken: string;
  let providerToken: string;
  let providerId: string;
  let packageId: string;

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

    const cRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'buyer@test.com',
        password: 'Password123!',
        firstName: 'Zeynep',
        lastName: 'Ak',
        username: 'zeynep_ak',
        roles: [UserRole.CUSTOMER],
      });
    customerToken = cRes.body.data.accessToken;

    const pRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'designer@test.com',
        password: 'Password123!',
        firstName: 'Emre',
        lastName: 'Tas',
        username: 'emre_tas',
        roles: [UserRole.FREELANCER],
      });
    providerToken = pRes.body.data.accessToken;
    providerId = pRes.body.data.user.id;

    const catRes = await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Grafik Tasarım', slug: 'grafik-tasarim', commissionRate: '15.00' });

    const srvRes = await request(app.getHttpServer())
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${providerToken}`)
      .send({
        categoryId: catRes.body.data.id,
        title: 'Kurumsal Logo Tasarımı',
        description: 'Vektörel profesyonel logo.',
        packages: [
          {
            tier: 'BASIC',
            title: 'Temel Logo',
            description: '2 konsept',
            price: '2000.00',
            deliveryDays: 3,
            revisionLimit: 1,
          },
        ],
      });
    packageId = srvRes.body.data.packages[0].id;

    await request(app.getHttpServer())
      .patch(`/api/v1/services/${srvRes.body.data.id}/moderate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'ACTIVE' });
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('Live-safe payment routes stay disabled without altering order or checkout state', async () => {
    const originalMode = process.env.PAYMENT_MODE;
    process.env.PAYMENT_MODE = 'disabled';
    try {
      const response = await request(app.getHttpServer()).post('/api/v1/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ purchaseModel: PurchaseModel.SERVICE_PACKAGE, sourceId: packageId }).expect(201);
      const id = response.body.data.id;
      const me = (req: request.Test) => req.set('Authorization', `Bearer ${customerToken}`);
      const ordersBase = '/api/v1/orders';
      const mode = await me(request(app.getHttpServer()).get(ordersBase + '/checkout-mode')).expect(200);
      expect(mode.body.data.mode).toBe('DISABLED');
      await me(request(app.getHttpServer()).post(ordersBase + '/' + id + '/pay')).expect(503);
      await me(request(app.getHttpServer()).post(ordersBase + '/' + id + '/checkout')).expect(503);
      const status = await me(request(app.getHttpServer()).get(ordersBase + '/' + id + '/checkout')).expect(200);
      expect(status.body.data.phase).toBe('NOT_STARTED');
      const order = await me(request(app.getHttpServer()).get(ordersBase + '/' + id)).expect(200);
      expect(order.body.data.status).toBe('CREATED');
      await me(request(app.getHttpServer()).post('/api/v1/subscriptions/subscribe')).send({ planCode: 'PRO' }).expect(503);
      await request(app.getHttpServer()).post('/api/v1/finance/payouts').set('Authorization', `Bearer ${providerToken}`)
        .send({ amount: '100.00', iban: 'TR070006200352700006943442', accountHolder: 'Sandbox Test' }).expect(503);
    } finally {
      if (originalMode === undefined) delete process.env.PAYMENT_MODE;
      else process.env.PAYMENT_MODE = originalMode;
    }
  });
  it('Sipariş -> Ödeme(Escrow) -> Mesajlaşma -> Teslimat -> Revizyon -> Onay -> Hakediş -> Yorum akışı uçtan uca çalışmalı', async () => {
    // 1. Sipariş oluştur (2000 TL, %15 komisyon = 300 TL komisyon, 1700 TL net hakediş)
    const orderRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        purchaseModel: PurchaseModel.SERVICE_PACKAGE,
        sourceId: packageId,
      })
      .expect(201);

    const orderId = orderRes.body.data.id;
    expect(Number(orderRes.body.data.commissionAmount)).toBe(300);
    expect(Number(orderRes.body.data.netProviderAmount)).toBe(1700);

    // 2. Ödeme & Escrow
    await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/pay`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(201);

    // Bekleyen hakediş 1700 TL olmalı
    const walletBefore = await request(app.getHttpServer())
      .get('/api/v1/finance/wallet/me')
      .set('Authorization', `Bearer ${providerToken}`)
      .expect(200);
    expect(walletBefore.body.data.pendingBalance).toBe(1700);
    expect(walletBefore.body.data.availableBalance).toBe(0);

    // 3. Mesajlaşma
    const convRes = await request(app.getHttpServer())
      .post('/api/v1/messaging/conversations')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ recipientId: providerId, orderId })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/messaging/conversations/${convRes.body.data.id}/messages`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ body: 'Merhaba, marka adımız NovaTech.' })
      .expect(201);

    const provConvsRes = await request(app.getHttpServer())
      .get('/api/v1/messaging/conversations')
      .set('Authorization', `Bearer ${providerToken}`)
      .expect(200);
    expect(provConvsRes.body.data[0].peer.displayName).toBeTruthy();
    expect(provConvsRes.body.data[0].lastMessageBody).toBe('Merhaba, marka adımız NovaTech.');
    expect(provConvsRes.body.data[0].unreadCount).toBe(1);

    // 4. İlk teslimat -> Revizyon -> İkinci teslimat -> Onay
    await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/deliver`)
      .set('Authorization', `Bearer ${providerToken}`)
      .send({ message: 'İlk tasarım ektedir.', fileUrls: ['https://cdn.example.com/v1.png'] })
      .expect(201);

    const myOrdersRes = await request(app.getHttpServer())
      .get('/api/v1/orders/me')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(myOrdersRes.body.data[0].deliveries).toHaveLength(1);
    expect(myOrdersRes.body.data[0].deliveries[0].fileUrls[0]).toBe('https://cdn.example.com/v1.png');

    await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/revision`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ reason: 'Renk tonunu biraz koyulaştırabilir miyiz?' })
      .expect(201);

    // 2. revizyon limiti aşıldığı için reddedilmeli
    await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/deliver`)
      .set('Authorization', `Bearer ${providerToken}`)
      .send({ message: 'Revize edilmiş tasarım.', fileUrls: ['https://cdn.example.com/v2.png'] })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/revision`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ reason: 'Bir revizyon daha' })
      .expect(400);

    // Onay
    const approveRes = await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/approve`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(201);
    expect(approveRes.body.data.status).toBe(OrderStatus.COMPLETED);

    // 5. Finans defteri kontrolü: Kullanılabilir bakiye 1700, Platform komisyonu 300
    const walletAfter = await request(app.getHttpServer())
      .get('/api/v1/finance/wallet/me')
      .set('Authorization', `Bearer ${providerToken}`)
      .expect(200);
    expect(walletAfter.body.data.pendingBalance).toBe(0);
    expect(walletAfter.body.data.availableBalance).toBe(1700);

    const summaryRes = await request(app.getHttpServer())
      .get('/api/v1/finance/summary')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(summaryRes.body.data.escrowBalance).toBe(0);
    expect(summaryRes.body.data.totalCommissionRevenue).toBe(300);

    // 6. Değerlendirme ve ortalama puan güncellemesi + Uzman yanıtı
    const revCreateRes = await request(app.getHttpServer())
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        orderId,
        overallRating: 5,
        qualityRating: 5,
        communicationRating: 5,
        timelinessRating: 5,
        comment: 'Harika logo, hızlı teslimat!',
      })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/reviews/${revCreateRes.body.data.id}/respond`)
      .set('Authorization', `Bearer ${providerToken}`)
      .send({ response: 'Teşekkürler, tekrar çalışmak dileğiyle!' })
      .expect(200);

    const profileRes = await request(app.getHttpServer())
      .get('/api/v1/profiles/emre_tas')
      .expect(200);
    expect(Number(profileRes.body.data.averageRating)).toBe(5);
    expect(profileRes.body.data.completedJobsCount).toBe(1);
    expect(profileRes.body.data.services).toHaveLength(1);
    expect(profileRes.body.data.reviews).toHaveLength(1);
    expect(profileRes.body.data.reviews[0].response).toBe('Teşekkürler, tekrar çalışmak dileğiyle!');

    // 7. Para çekme talebi (Payout Request)
    const payoutRes = await request(app.getHttpServer())
      .post('/api/v1/finance/payouts')
      .set('Authorization', `Bearer ${providerToken}`)
      .send({
        amount: '500.00',
        iban: 'TR330006100519786457841326',
        accountHolder: 'Emre Tas',
      })
      .expect(201);
    expect(payoutRes.body.data.status).toBe('PENDING');

    const walletAfterPayout = await request(app.getHttpServer())
      .get('/api/v1/finance/wallet/me')
      .set('Authorization', `Bearer ${providerToken}`)
      .expect(200);
    expect(walletAfterPayout.body.data.availableBalance).toBe(1200);

    const paidRes = await request(app.getHttpServer())
      .patch(`/api/v1/finance/payouts/${payoutRes.body.data.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'PAID', note: 'Havale gonderildi' })
      .expect(200);
    expect(paidRes.body.data.status).toBe('PAID');
  });
});
