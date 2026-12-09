import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { UserRole } from '@marketplace/shared';

describe('Aşama 3: Dinamik Kategori ve Alt Kategori Sistemi', () => {
  let app: INestApplication;
  let adminToken: string;
  let customerToken: string;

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
    customerToken = await jwt.signAsync(
      { sub: '00000000-0000-0000-0000-000000000002', email: 'user@test.com', roles: [UserRole.CUSTOMER] },
      { secret },
    );
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('Normal müşteri kategori oluşturamamalı (403)', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ name: 'Yetkisiz', slug: 'yetkisiz' })
      .expect(403);
  });

  it('Admin sınırsız derinlikte kategori ağacı ve dinamik form alanları oluşturabilmeli', async () => {
    const rootRes = await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Ev ve Yaşam',
        slug: 'ev-ve-yasam',
        categoryType: 'PHYSICAL',
        commissionRate: '12.00',
      })
      .expect(201);

    const subRes = await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        parentId: rootRes.body.data.id,
        name: 'Klima Montajı ve Servis',
        slug: 'klima-montaj-servis',
        categoryType: 'PHYSICAL',
        commissionRate: '12.00',
        minPrice: '500.00',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/categories/${subRes.body.data.id}/attributes`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fieldKey: 'btu_capacity',
        label: 'Klima Kapasitesi (BTU)',
        fieldType: 'SELECT',
        options: ['9000 BTU', '12000 BTU', '18000 BTU', '24000 BTU'],
        isRequired: true,
      })
      .expect(201);

    const treeRes = await request(app.getHttpServer()).get('/api/v1/categories').expect(200);
    expect(treeRes.body.data).toHaveLength(1);
    expect(treeRes.body.data[0].children).toHaveLength(1);
    expect(treeRes.body.data[0].children[0].slug).toBe('klima-montaj-servis');

    const detailRes = await request(app.getHttpServer())
      .get('/api/v1/categories/klima-montaj-servis')
      .expect(200);
    expect(detailRes.body.data.attributes).toHaveLength(1);
    expect(detailRes.body.data.attributes[0].fieldKey).toBe('btu_capacity');
  });
});
