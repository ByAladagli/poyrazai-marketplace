import 'reflect-metadata';
import { createHmac, randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';
import { DETAIL, INIT, SANDBOX, sponsorSettings } from '../src/sponsorship/sponsor-provider';

const env = {SPONSORSHIP_MODE:'iyzico-sandbox',SPONSORSHIP_PRICE_KURUS:'45075',SPONSORSHIP_DURATION_DAYS:'7',
  SPONSORSHIP_IYZICO_API_KEY:'sandbox-example', SPONSORSHIP_IYZICO_SECRET_KEY:'sandbox-secret-example',
  SPONSORSHIP_CALLBACK_BASE:'https://api.example.test/api/v1/sponsorship/callback/', WEB_URL:'https://www.example.test',
  SPONSORSHIP_SANDBOX_BUYER_JSON:JSON.stringify({name:'Test',surname:'Account',identityNumber:'11111111111',
    email:'buyer@example.test',gsmNumber:'+905350000000',registrationAddress:'Test Caddesi 1',city:'Ankara',zipCode:'06000'})};
const secret = env.SPONSORSHIP_IYZICO_SECRET_KEY;
const hash = (message: string) => createHmac('sha256',secret).update(message).digest('hex');
const sign = (...fields: string[]) => hash(fields.join(':'));
const validToken = randomUUID();
const paymentId = '333773';
const base = '/api/v1/sponsorship';
let app: INestApplication;
let access = '';
let userId = '';

describe('Sponsor placement; signed provider evidence in isolated PGlite', () => {
  const req = () => request(app.getHttpServer());
  beforeAll(async () => {
    vi.stubEnv('PGLITE_DATA_DIR','memory://');
    vi.stubEnv('DATABASE_URL','');
    for (const [name,value] of Object.entries(env)) vi.stubEnv(name,value);
    app = (await Test.createTestingModule({imports:[AppModule]}).compile()).createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true}));
    await app.init();
    const account = await req().post('/api/v1/auth/register').send({
      email:'owner@example.test',password:'Password123!',firstName:'Vitrin',lastName:'Ustası',username:'vitrin_usta'
    }).expect(201);
    access = 'Bearer ' + account.body.data.accessToken;
    userId = account.body.data.user.id;
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    if (app) await app.close();
  });

  it('requires explicit provider mode, owner approval and price for actual charges', () => {
    expect(sponsorSettings({...env,NODE_ENV:'production'})).toBeNull();
    expect(sponsorSettings({...env,SPONSORSHIP_MODE:'iyzico-live',NODE_ENV:'production'})).toBeNull();
    expect(sponsorSettings({...env,SPONSORSHIP_PRICE_KURUS:'0'})).toBeNull();
    expect(sponsorSettings({...env,SPONSORSHIP_IYZICO_API_KEY:'live-key'})).toBeNull();
    expect(sponsorSettings({...env,SPONSORSHIP_CALLBACK_BASE:'http://api.example.test/api/v1/sponsorship/callback/'})).toBeNull();
  });

  it('publishes once only after exact confirmed payment, hides restricted/expired profiles, and never exposes test placements in production', async () => {
    const requestId = randomUUID();
    let placementId = '';
    let signed = true;
    let wrongAmount = false;
    let approved = false;
    const fetcher = vi.fn<typeof fetch>(async (address, options) => {
      const url = new URL(String(address));
      const raw = String(options?.body);
      const payload = JSON.parse(raw);
      const headers = new Headers(options?.headers);
      const nonce = headers.get('x-iyzi-rnd');
      expect(url.origin).toBe(SANDBOX);
      expect(Buffer.from(headers.get('Authorization')!.split(' ')[1],'base64').toString()).toContain(hash(nonce+url.pathname+raw));
      if (url.pathname === INIT) {
        placementId = payload.conversationId;
        expect(payload.basketId).toBe(placementId);
        expect(payload.paidPrice).toBe('450.75');
        expect(payload.basketItems[0]).not.toHaveProperty('subMerchantKey');
        expect(payload.basketItems[0]).not.toHaveProperty('subMerchantPrice');
        expect(payload.buyer.id).toBe(userId);
        return Response.json({status:'success',conversationId:placementId,token:validToken,tokenExpireTime:600,
          paymentPageUrl:SANDBOX+'/checkoutform/example',signature:sign(placementId,validToken)});
      }
      expect(url.pathname).toBe(DETAIL);
      const amount = wrongAmount ? '451.75' : '450.75';
      return Response.json({status:'success',conversationId:placementId,basketId:placementId,token:validToken,
        paymentStatus:'SUCCESS',fraudStatus:approved?1:0,paymentId,currency:'TRY',paidPrice:amount,price:amount,
        signature:signed?sign('SUCCESS',paymentId,'TRY',placementId,placementId,amount,amount,validToken):'a'.repeat(64),
        itemTransactions:[{itemId:placementId,paymentTransactionId:'99887',price:amount,paidPrice:amount}]});
    });
    vi.stubGlobal('fetch',fetcher);
    const cards = async () => (await req().get(base+'/placements').expect('Cache-Control','no-store').expect(200)).body.data;
    await req().get(base+'/me').expect(401);
    await req().post(base+'/checkout').send({requestId}).expect(401);
    await req().post(base+'/checkout').set('Authorization',access).send({requestId}).expect(403);
    await req().post('/api/v1/users/me/roles').set('Authorization',access).send({role:'FREELANCER'}).expect(201);
    const settings = await req().get(base+'/me').set('Authorization',access).expect(200);
    expect(settings.body.data).toMatchObject({enabled:true,priceKurus:45075,durationDays:7,requiresBuyer:false,status:'NONE'});
    const checkout = (await req().post(base+'/checkout').set('Authorization',access).send({requestId}).expect(201)).body.data;
    expect(checkout).toEqual({placementId,checkoutUrl:SANDBOX+'/checkoutform/example'});
    expect((await req().post(base+'/checkout').set('Authorization',access).send({requestId}).expect(201)).body.data).toEqual(checkout);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(await cards()).toEqual([]);
    const callback = base+'/callback/'+placementId;
    await req().post(callback).type('form').send({token:randomUUID()}).expect(303).expect('Location',env.WEB_URL+'/freelancer?sponsorship=invalid');
    await req().post(callback).type('form').send({token:validToken}).expect(303).expect('Location',env.WEB_URL+'/freelancer?sponsorship=pending');
    approved = true;
    wrongAmount = true;
    await req().post(callback).send({token:validToken}).expect(502);
    wrongAmount = false;
    signed = false;
    await req().post(callback).send({token:validToken}).expect(502);
    expect(await cards()).toEqual([]);
    signed = true;
    const notice = {iyziEventType:'CHECKOUT_FORM_AUTH',iyziPaymentId:paymentId,token:validToken,paymentConversationId:placementId,status:'SUCCESS'};
    const noticeSig = hash(secret+notice.iyziEventType+paymentId+validToken+placementId+notice.status);
    await req().post(base+'/webhook').send(notice).expect(403);
    await req().post(base+'/webhook').set('X-IYZ-SIGNATURE-V3',noticeSig).send(notice).expect(204);
    const before = await cards();
    expect(before).toHaveLength(1);
    expect(Object.keys(before[0]).sort()).toEqual(['city','displayName','endsAt','headline','startsAt','username']);
    expect(before[0].username).toBe('vitrin_usta');
    await req().post(callback).send({token:validToken}).expect(303).expect('Location',env.WEB_URL+'/freelancer?sponsorship=verified');
    expect(await cards()).toEqual(before);
    const me = await req().get(base+'/me').set('Authorization',access).expect(200);
    expect(me.body.data.status).toBe('ACTIVE');
    await req().post(base+'/checkout').set('Authorization',access).send({requestId:randomUUID()}).expect(409);
    vi.stubEnv('NODE_ENV','production');
    expect(await cards()).toEqual([]);
    vi.stubEnv('NODE_ENV','test');
    const db = app.get(DatabaseService).db;
    await db.execute(sql`UPDATE users SET is_suspended=true WHERE id=${userId}`);
    expect(await cards()).toEqual([]);
    await db.execute(sql`UPDATE users SET is_suspended=false WHERE id=${userId}`);
    await db.execute(sql`UPDATE sponsor_placements SET starts_at=NOW()-interval '2 days',ends_at=NOW()-interval '1 day' WHERE id=${placementId}`);
    expect(await cards()).toEqual([]);
  });
});
