import { BadGatewayException, BadRequestException } from '@nestjs/common';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const INIT = '/payment/iyzipos/checkoutform/initialize/auth/ecom';
export const DETAIL = '/payment/iyzipos/checkoutform/auth/ecom/detail';
export const SANDBOX = 'https://sandbox-api.iyzipay.com';
export const LIVE = 'https://api.iyzipay.com';

type Json = Record<string, unknown>;
type Mode = 'LIVE' | 'SANDBOX';
export interface Buyer {
  name: string; surname: string; identityNumber: string; gsmNumber: string;
  registrationAddress: string; city: string; zipCode: string;
}
export interface SponsorSettings {
  mode: Mode; host: string; apiKey: string; secret: string; priceKurus: number; durationDays: number;
  callbackBase: URL; returnUrl: URL; approvedLegalRevision: number|null; fixture?: Buyer & {email: string};
}

const digits = (s: string | undefined, max: number) => s && /^[1-9]\d*$/.test(s) && Number(s) <= max ? Number(s) : null;
const asRecord = (x: unknown): x is Json => x !== null && typeof x === 'object' && !Array.isArray(x);
export const validToken = (x: unknown): x is string => typeof x === 'string' && /^[A-Za-z0-9._-]{16,250}$/.test(x);
export const tokenHash = (value: string) => createHash('sha256').update(value).digest('hex');
export const validUuid = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const hmac = (key: string, value: string) => createHmac('sha256', key).update(value).digest('hex');
function verify(secret: string, signature: unknown, values: string[]) {
  return typeof signature === 'string' && /^[a-f0-9]{64}$/i.test(signature) &&
    timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(hmac(secret, values.join(':')), 'hex'));
}
function https(value: string | undefined): URL | null {
  try {
    const u = new URL(value || '');
    return u.protocol === 'https:' && !u.port && !u.username && !u.password && !u.search && !u.hash ? u : null;
  } catch { return null; }
}
export function parseBuyer(value: unknown): Buyer | null {
  if (!asRecord(value)) return null;
  const limit = {name: 100, surname: 100, identityNumber: 11, gsmNumber: 16, registrationAddress: 240, city: 100, zipCode: 10};
  const pairs = Object.entries(limit).map(([key, limit]) => {
    const v = value[key];
    return [key, typeof v === 'string' && v.trim().length > 0 && v.trim().length <= limit && !/[\u0000-\u001f]/.test(v) ? v.trim() : null] as const;
  });
  if (pairs.some(([,v]) => !v)) return null;
  const buyer = Object.fromEntries(pairs) as unknown as Buyer;
  return /^[1-9]\d{10}$/.test(buyer.identityNumber) && /^\+[1-9]\d{7,14}$/.test(buyer.gsmNumber) &&
    /^\d{5}$/.test(buyer.zipCode) ? buyer : null;
}
export function sponsorSettings(env = process.env): SponsorSettings | null {
  const sandbox = env.SPONSORSHIP_MODE === 'iyzico-sandbox' && env.NODE_ENV !== 'production';
  const live = env.SPONSORSHIP_MODE === 'iyzico-live' && env.NODE_ENV === 'production' &&
    env.SPONSORSHIP_LIVE_CONTRACT_APPROVED === '1';
  if (!sandbox && !live) return null;
  const key = env.SPONSORSHIP_IYZICO_API_KEY?.trim();
  const secret = env.SPONSORSHIP_IYZICO_SECRET_KEY?.trim();
  const priceKurus = digits(env.SPONSORSHIP_PRICE_KURUS, 100000000);
  const durationDays = digits(env.SPONSORSHIP_DURATION_DAYS, 365);
  const callbackBase = https(env.SPONSORSHIP_CALLBACK_BASE);
  const web = https(env.WEB_URL);
  if (!key || !secret || key.startsWith('sandbox-') !== sandbox || secret.startsWith('sandbox-') !== sandbox ||
      !priceKurus || !durationDays || !web || !callbackBase || callbackBase.pathname !== '/api/v1/sponsorship/callback/') return null;
  const settings: SponsorSettings = {mode: live ? 'LIVE' : 'SANDBOX', host: live ? LIVE : SANDBOX, apiKey: key,
    secret, priceKurus, durationDays, callbackBase, approvedLegalRevision:digits(env.SPONSORSHIP_APPROVED_LEGAL_REVISION, 2147483647), returnUrl: new URL('/freelancer', web)};
  if (!sandbox) return settings;
  try {
    const data: unknown = JSON.parse(env.SPONSORSHIP_SANDBOX_BUYER_JSON || '');
    const buyer = parseBuyer(data);
    if (!buyer || !asRecord(data) || typeof data.email !== 'string' || !/^[^\s@]+@[^\s@]+\.test$/i.test(data.email)) return null;
    return {...settings, fixture: {...buyer, email: data.email}};
  } catch { return null; }
}
export function cents(kurus: number) {
  const parts = [Math.trunc(kurus / 100), String(kurus % 100).padStart(2,'0').replace(/0+$/, '')];
  return parts[1] ? parts.join('.') : String(parts[0]);
}
function canonical(raw: unknown) {
  if (typeof raw !== 'number' && typeof raw !== 'string') return null;
  const s = String(raw);
  if (!/^(?:0|[1-9]\d{0,8})(?:\.\d{1,2})?$/.test(s)) return null;
  return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s;
}
async function request(cfg: SponsorSettings, path: string, payload: Json, transport: typeof fetch) {
  const body = JSON.stringify(payload);
  const nonce = randomBytes(16).toString('hex');
  const signed = hmac(cfg.secret, nonce + path + body);
  const auth = Buffer.from('apiKey:' + cfg.apiKey + '&randomKey:' + nonce + '&signature:' + signed).toString('base64');
  try {
    const response = await transport(cfg.host + path, {method:'POST', headers:{'Content-Type':'application/json', 'Authorization':'IYZWSv2 ' + auth, 'x-iyzi-rnd':nonce},
      body, redirect:'error', signal:AbortSignal.timeout(10000)});
    const data: unknown = await response.json();
    if (response.ok && asRecord(data) && data.status === 'success') return data;
  } catch { /* Never propagate provider payload: it may contain personal data. */ }
  throw new BadGatewayException('Ödeme sağlayıcısından doğrulanabilir yanıt alınamadı.');
}
function hostedUrl(raw: unknown, host: string): string | null {
  if (typeof raw !== 'string' || raw.length > 1500) return null;
  try {
    const url = new URL(raw);
    return url.origin === host && url.pathname.startsWith('/checkoutform/') && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
export async function initialize(cfg: SponsorSettings, input: {id:string; priceKurus:number; userId:string; email:string; buyer?: unknown; ip: string}, fetcher = fetch) {
  const buyer = cfg.fixture || parseBuyer(input.buyer);
  if (!buyer) throw new BadRequestException('Ödeme için geçerli fatura bilgileri gerekli.');
  const price = cents(input.priceKurus);
  const address = {contactName: buyer.name + ' ' + buyer.surname, address: buyer.registrationAddress, city: buyer.city, country:'Turkey', zipCode: buyer.zipCode};
  const out = await request(cfg, INIT, {locale:'tr', conversationId:input.id, basketId:input.id, price, paidPrice:price, currency:'TRY',
    paymentGroup:'PRODUCT', enabledInstallments:[1], callbackUrl:new URL(input.id,cfg.callbackBase).href,
    buyer:{...buyer, id:input.userId, ip:cfg.fixture ? '127.0.0.1' : input.ip, country:'Turkey', email:cfg.fixture?.email || input.email},
    shippingAddress:address, billingAddress:address,
    basketItems:[{id:input.id, name:'Sponsorlu profil vitrini', category1:'Reklam', itemType:'VIRTUAL', price}]}, fetcher);
  const url = hostedUrl(out.paymentPageUrl, cfg.host);
  if (out.conversationId !== input.id || !validToken(out.token) || !url || !verify(cfg.secret,out.signature,[input.id,out.token])) {
    throw new BadGatewayException('Ödeme bağlantısı doğrulanamadı.');
  }
  const expiry = Number(out.tokenExpireTime);
  return {url, tokenDigest:tokenHash(out.token), ttl:Number.isSafeInteger(expiry) && expiry > 0 && expiry <= 3600 ? expiry : 600};
}
export async function retrieve(cfg: SponsorSettings, input: {id:string; priceKurus:number; token:string}, fetcher = fetch) {
  const out = await request(cfg, DETAIL, {locale:'tr', conversationId:input.id, token:input.token}, fetcher);
  const provided = canonical(out.price);
  const paid = canonical(out.paidPrice);
  const expected = cents(input.priceKurus);
  if (out.conversationId !== input.id || out.basketId !== input.id || out.token !== input.token || out.currency !== 'TRY' ||
      paid !== expected || provided !== expected || typeof out.paymentStatus !== 'string' || typeof out.paymentId !== 'string' ||
      !/^[A-Za-z0-9_-]{1,120}$/.test(out.paymentId) || !verify(cfg.secret,out.signature,[out.paymentStatus,out.paymentId,'TRY',input.id,input.id,paid,provided,input.token])) {
    throw new BadGatewayException('Ödeme sonucu ve tutarı doğrulanamadı.');
  }
  if (out.paymentStatus !== 'SUCCESS' || out.fraudStatus !== 1) return null;
  const items: unknown[] = Array.isArray(out.itemTransactions) ? out.itemTransactions : [];
  const item = items[0];
  if (items.length !== 1 || !asRecord(item) || item.itemId !== input.id ||
      canonical(item.price) !== expected || canonical(item.paidPrice) !== expected ||
      typeof item.paymentTransactionId !== 'string' || !/^[A-Za-z0-9_-]{1,120}$/.test(item.paymentTransactionId)) {
    throw new BadGatewayException('Sponsorlu profil ödeme kalemi doğrulanamadı.');
  }
  return {paymentId:out.paymentId, transactionId:item.paymentTransactionId};
}

export function verifiedHostedNotice(cfg: SponsorSettings, data: unknown, signature: unknown) {
  if (!asRecord(data) || !validUuid(data.paymentConversationId) || !validToken(data.token) ||
      typeof data.iyziEventType !== 'string' || !/^[A-Z_]{1,50}$/.test(data.iyziEventType) ||
      typeof data.status !== 'string' || !/^[A-Z_]{1,40}$/.test(data.status) ||
      (typeof data.iyziPaymentId !== 'string' && typeof data.iyziPaymentId !== 'number') ||
      (typeof data.iyziPaymentId === 'number' && !Number.isSafeInteger(data.iyziPaymentId)) ||
      !/^\d{1,30}$/.test(String(data.iyziPaymentId)) ||
      typeof signature !== 'string' || !/^[a-f0-9]{64}$/i.test(signature)) return null;
  const value = cfg.secret + data.iyziEventType + data.iyziPaymentId + data.token + data.paymentConversationId + data.status;
  if (!timingSafeEqual(Buffer.from(signature,'hex'), Buffer.from(hmac(cfg.secret,value),'hex'))) return null;
  return {id:data.paymentConversationId, token:data.token, status:data.status, paymentId:String(data.iyziPaymentId)};
}

