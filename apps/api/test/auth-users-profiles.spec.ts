import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { UserRole, WorkMode } from '@marketplace/shared';

describe('Aşama 2: Kimlik, Çoklu Rol ve Profil Sistemi', () => {
  let app: INestApplication;
  let accessToken: string;
  let refreshToken: string;
  let userId: string;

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
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('Kullanıcı kayıt olabilmeli ve varsayılan CUSTOMER rolünü almalı', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'ahmet@example.com',
        password: 'Password123!',
        firstName: 'Ahmet',
        lastName: 'Yilmaz',
        username: 'ahmet_yilmaz',
      })
      .expect(201);

    expect(res.body.success).toBe(true);
    expect(res.body.data.user.roles).toContain(UserRole.CUSTOMER);
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.refreshToken).toBeTruthy();

    accessToken = res.body.data.accessToken;
    refreshToken = res.body.data.refreshToken;
    userId = res.body.data.user.id;
  });

  it('Aynı hesapla ikinci hesap açmadan FREELANCER rolü ekleyebilmeli', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/users/me/roles')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ role: UserRole.FREELANCER })
      .expect(201);

    expect(res.body.data.roles).toContain(UserRole.CUSTOMER);
    expect(res.body.data.roles).toContain(UserRole.FREELANCER);
  });

  it('Profilini güncelleyip vitrin sayfasından görüntüleyebilmeli', async () => {
    await request(app.getHttpServer())
      .patch('/api/v1/profiles/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        headline: 'Senior Full-Stack & Next.js Uzmanı',
        city: 'İstanbul',
        workMode: WorkMode.HYBRID,
        skills: ['Next.js', 'NestJS', 'PostgreSQL'],
      })
      .expect(200);

    const publicRes = await request(app.getHttpServer())
      .get('/api/v1/profiles/ahmet_yilmaz')
      .expect(200);

    expect(publicRes.body.data.headline).toBe('Senior Full-Stack & Next.js Uzmanı');
    expect(publicRes.body.data.city).toBe('İstanbul');
    expect(publicRes.body.data.skills).toContain('NestJS');
  });

  it('Yetkisiz kullanıcı admin kullanıcı listesine erişememeli (403)', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(403);
  });

  it('Refresh token ile yeni token alabilmeli ve logout sonrası eski token reddedilmeli', async () => {
    const refreshRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken })
      .expect(201);

    const newRefresh = refreshRes.body.data.refreshToken;
    expect(newRefresh).toBeTruthy();

    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .send({ refreshToken: newRefresh })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: newRefresh })
      .expect(401);
  });

  it('Parola sıfırlama ve e-posta doğrulama akışı çalışmalı', async () => {
    const forgotRes = await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'ahmet@example.com' })
      .expect(201);
    const code = forgotRes.body.data.devCode;
    expect(code).toBeTruthy();

    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({ email: 'ahmet@example.com', code, newPassword: 'NewPassword123!' })
      .expect(201);

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: 'ahmet@example.com', password: 'NewPassword123!' })
      .expect(201);

    const newAccess = loginRes.body.data.accessToken;
    const reqVerify = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-email/request')
      .set('Authorization', `Bearer ${newAccess}`)
      .expect(201);

    const confirmRes = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-email/confirm')
      .set('Authorization', `Bearer ${newAccess}`)
      .send({ code: reqVerify.body.data.devCode })
      .expect(201);
    expect(confirmRes.body.data.isEmailVerified).toBe(true);
  });
});
