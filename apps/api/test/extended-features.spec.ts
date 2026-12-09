import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { OrderStatus, PurchaseModel, UserRole } from '@marketplace/shared';

describe('Faz A: Uyuşmazlık/İade, Firma/Ekip, Abonelik/Kupon, Kaçak Kalkanı ve AI Asistan', () => {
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

    const adminReg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'admin-ext@test.com',
        password: 'Password123!',
        firstName: 'Admin',
        lastName: 'User',
        username: 'admin_ext',
      });
    const jwt = app.get(JwtService);
    const secret = process.env.JWT_SECRET || 'dev-super-secret-change-in-production-min-32-chars';
    adminToken = await jwt.signAsync(
      { sub: adminReg.body.data.user.id, email: 'admin-ext@test.com', roles: [UserRole.SUPER_ADMIN] },
      { secret },
    );

    const cRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'c2@test.com',
        password: 'Password123!',
        firstName: 'Ali',
        lastName: 'Veli',
        username: 'ali_veli',
        roles: [UserRole.CUSTOMER],
      });
    customerToken = cRes.body.data.accessToken;

    const pRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'p2@test.com',
        password: 'Password123!',
        firstName: 'Selin',
        lastName: 'Yildiz',
        username: 'selin_ajans',
        roles: [UserRole.FREELANCER],
      });
    providerToken = pRes.body.data.accessToken;
    providerId = pRes.body.data.user.id;

    const catRes = await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Yazılım ve Teknoloji', slug: 'yazilim-teknoloji', categoryType: 'DIGITAL' });

    const srvRes = await request(app.getHttpServer())
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${providerToken}`)
      .send({
        categoryId: catRes.body.data.id,
        title: 'API Geliştirme',
        description: 'NestJS API',
        packages: [{ tier: 'BASIC', title: 'Temel', description: 'API', price: '1000.00', deliveryDays: 2 }],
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

  it('Uyuşmazlık açılıp admin tarafından müşteriye iade (RESOLVED_REFUND) yapılabilmeli', async () => {
    const orderRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ purchaseModel: PurchaseModel.SERVICE_PACKAGE, sourceId: packageId })
      .expect(201);
    const orderId = orderRes.body.data.id;

    await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/pay`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(201);

    const dispRes = await request(app.getHttpServer())
      .post('/api/v1/disputes')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ orderId, reason: 'Hizmet veren zamanında dönüş yapmadı.' })
      .expect(201);

    const resolveRes = await request(app.getHttpServer())
      .post(`/api/v1/disputes/${dispRes.body.data.id}/resolve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'RESOLVED_REFUND', resolutionNote: 'Müşteriye tam iade onaylandı.' })
      .expect(201);

    expect(resolveRes.body.data.status).toBe('RESOLVED_REFUND');

    const ordDetail = await request(app.getHttpServer())
      .get(`/api/v1/orders/${orderId}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(ordDetail.body.data.status).toBe(OrderStatus.REFUNDED);

    const wallet = await request(app.getHttpServer())
      .get('/api/v1/finance/wallet/me')
      .set('Authorization', `Bearer ${providerToken}`)
      .expect(200);
    expect(wallet.body.data.pendingBalance).toBe(0);
  });

  it('Firma oluşturulup üye eklenebilmeli', async () => {
    const compRes = await request(app.getHttpServer())
      .post('/api/v1/companies')
      .set('Authorization', `Bearer ${providerToken}`)
      .send({ name: 'Yıldız Dijital Ajans', city: 'İstanbul' })
      .expect(201);

    const memberRes = await request(app.getHttpServer())
      .post(`/api/v1/companies/${compRes.body.data.id}/members`)
      .set('Authorization', `Bearer ${providerToken}`)
      .send({ username: 'ali_veli', memberRole: 'SPECIALIST' })
      .expect(201);

    expect(memberRes.body.data.username).toBe('ali_veli');
  });

  it('Abonelik planları listelenebilmeli ve kupon doğrulanabilmeli', async () => {
    const plansRes = await request(app.getHttpServer()).get('/api/v1/subscriptions/plans').expect(200);
    expect(plansRes.body.data.length).toBeGreaterThanOrEqual(3);

    await request(app.getHttpServer())
      .post('/api/v1/subscriptions/coupons')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: 'HOSGELDIN20', discountPercent: 20, maxUses: 50 })
      .expect(201);

    const valRes = await request(app.getHttpServer())
      .post('/api/v1/subscriptions/coupons/validate')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ code: 'HOSGELDIN20' })
      .expect(201);
    expect(valRes.body.data.discountPercent).toBe(20);
  });

  it('Mesajlaşmada IBAN ve telefon paylaşıldığında Kaçak Kalkanı maskeleme yapmalı', async () => {
    const convRes = await request(app.getHttpServer())
      .post('/api/v1/messaging/conversations')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ recipientId: providerId })
      .expect(201);

    const msgRes = await request(app.getHttpServer())
      .post(`/api/v1/messaging/conversations/${convRes.body.data.id}/messages`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ body: 'Bana 05321234567 no veya TR120001001234567890123456 IBAN at.' })
      .expect(201);

    expect(msgRes.body.data.shieldTriggered).toBe(true);
    expect(msgRes.body.data.body).toContain('[TELEFON GİZLENDİ');
    expect(msgRes.body.data.body).toContain('[IBAN GİZLENDİ');
  });

  it('AI İş Asistanı doğal dil cümlesini doğru modele ve şehre çözümlemeli', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/ai/parse-intent')
      .send({ prompt: 'Mardin Midyat için klima montajı yaptırmak istiyorum' })
      .expect(201);

    expect(res.body.data.recommendedModel).toBe('SERVICE_REQUEST');
    expect(res.body.data.detectedCity).toBe('Mardin');
  });

  it('Güvenlik: Kullanıcı engellendiğinde mevcut konuşmaya mesaj gönderememeli ve rol yükselttiğinde anında yetki almalı', async () => {
    // Müşteri yeni rol ekleyince eski token ile FREELANCER uç noktasına erişebilmeli
    await request(app.getHttpServer())
      .post('/api/v1/users/me/roles')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ role: 'FREELANCER' })
      .expect(201);

    await request(app.getHttpServer())
      .get('/api/v1/requests/matches/me')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    // Engelleme sonrası mevcut konuşmaya mesaj atılamamalı
    const convRes = await request(app.getHttpServer())
      .post('/api/v1/messaging/conversations')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ recipientId: providerId })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/messaging/block')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ userId: providerId })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/messaging/conversations/${convRes.body.data.id}/messages`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ body: 'Engel sonrası mesaj' })
      .expect(403);
  });

  it('Güvenlik: Sahte MIME türüyle yüklenen dosya magic-byte kontrolünden geçememeli ve forgot-password rate limit uygulamalı', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/uploads')
      .set('Authorization', `Bearer ${customerToken}`)
      .attach('file', Buffer.from('<html><script>alert(1)</script></html>'), {
        filename: 'evil.png',
        contentType: 'image/png',
      })
      .expect(400);

    for (let i = 0; i < 5; i++) {
      await request(app.getHttpServer())
        .post('/api/v1/auth/forgot-password')
        .send({ email: 'ratelimit@test.com' })
        .expect(201);
    }

    await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'ratelimit@test.com' })
      .expect(429);
  });
});
