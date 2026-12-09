import 'reflect-metadata';
import { describe,it,expect,beforeAll,afterAll } from 'vitest';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { DEFAULT_SITE_CONTENT, UserRole } from '@marketplace/shared';
import { DatabaseService } from '../src/database/database.service';
import { userRoles } from '../src/database/schema';

describe('Site içeriği: şirket, logo ve yasal belgeler',()=>{
  let app: INestApplication; let token: string; let normal: string;
  const base='/api/v1/site-content'; const password='Password123!';
  const req=()=>request(app.getHttpServer());
  beforeAll(async()=>{
    process.env.PGLITE_DATA_DIR='memory://';
    const testing=await Test.createTestingModule({imports:[AppModule]}).compile();
    app=testing.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist:true,forbidNonWhitelisted:true,transform:true }));
    await app.init();
    const acc=await req().post('/api/v1/auth/register').send({firstName:'Deneme',lastName:'Yönetici',email:'cms-admin@example.test',username:'cms_admin',password}).expect(201);
    normal=acc.body.data.accessToken;
    await app.get(DatabaseService).db.insert(userRoles).values({userId:acc.body.data.user.id,role:UserRole.SUPER_ADMIN});
    const login=await req().post('/api/v1/auth/login').send({identifier:'cms-admin@example.test',password}).expect(201);
    token=login.body.data.accessToken;
  });
  afterAll(async()=>{if(app)await app.close();});
  it('taslağı saklar, yönetici açıkça yayımlayınca gösterir ve eski sürümle ezilmesini önler',async()=>{
    const initial=(await req().get(base).expect('Cache-Control','no-store').expect(200)).body.data;
    expect(initial.revision).toBe(0);
    expect(initial.content.company.legalName).toBe('');
    await req().get(base+'/admin').expect(401);
    const admin=(await req().get(base+'/admin').set('Authorization','Bearer '+token).expect(200)).body.data;
    expect(admin.revision).toBe(0);
    const content=structuredClone(DEFAULT_SITE_CONTENT);
    content.brandName='Deneme Pazarı';
    content.heroTitle='Yeni ana başlık';
    content.company.legalName='Deneme İşletme';
    content.company.email='bilgi@example.test';
    content.pages['teslimat-ve-iade']={title:'Değişen teslimat başlığı',label:'İşlem metni',body:'## Teslimat\nTamamen değiştirilebilir test metni.'};
    await req().put(base+'/admin').set('Authorization','Bearer '+token)
      .send({revision:7,publish:false,content}).expect(409);
    const draft=(await req().put(base+'/admin').set('Authorization','Bearer '+token)
      .send({revision:0,publish:false,content}).expect(200)).body.data;
    expect(draft.revision).toBe(1); expect(draft.published).toBe(false);
    expect((await req().get(base).expect(200)).body.data.content.brandName).toBe(initial.content.brandName);
    await req().put(base+'/admin').set('Authorization','Bearer '+token)
      .send({revision:0,publish:false,content}).expect(409);
    const published=(await req().put(base+'/admin').set('Authorization','Bearer '+token)
      .send({revision:1,publish:true,content}).expect(200)).body.data;
    expect(published.published).toBe(true);
    const live=(await req().get(base).expect(200)).body.data;
    expect(live.revision).toBe(2); expect(live.content).toEqual(content); expect(live).not.toHaveProperty('draft');
    await req().put(base+'/admin').set('Authorization','Bearer '+token)
      .send({revision:2,publish:false,content:{...content,logoData:'data:image/png;base64,QUJDREVGRw=='}}).expect(400);
    await req().put(base+'/admin').set('Authorization','Bearer '+token)
      .send({revision:2,publish:false,content:{...content,company:{...content.company,bankAccount:'özel bilgi'}}}).expect(400);
  });
  it('rolü veritabanından kaldırılan eski yönetici oturumunu reddeder',async()=>{
    await app.get(DatabaseService).db.delete(userRoles);
    await req().get(base+'/admin').set('Authorization','Bearer '+token).expect(403);
    await req().get(base+'/admin').set('Authorization','Bearer '+normal).expect(403);
  });
});
