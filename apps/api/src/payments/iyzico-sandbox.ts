import { BadGatewayException } from '@nestjs/common';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

type Json = Record<string, unknown>;
const INIT = '/payment/iyzipos/checkoutform/initialize/auth/ecom';
const DETAIL = '/payment/iyzipos/checkoutform/auth/ecom/detail';
const HOST = 'https://sandbox-api.iyzipay.com';
const FIXTURE_FIELDS = ['name', 'surname', 'identityNumber', 'email', 'gsmNumber', 'registrationAddress', 'city', 'country', 'zipCode'] as const;
const tokenPattern = /^[a-zA-Z0-9._-]{16,250}$/;
export function validSandboxToken(value: unknown): value is string {
  return typeof value === 'string' && tokenPattern.test(value);
}
export function tokenDigest(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
function record(x: unknown): x is Json {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}
export function validId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
function amount(x: unknown): string | null {
  if (typeof x !== 'string' && typeof x !== 'number') return null;
  const value = String(x);
  if (!/^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/.test(value)) return null;
  return value.includes('.') ? value.replace(/0+$/, '').replace(/\.$/, '') : value;
}
const hmac = (secret: string, value: string) => createHmac('sha256', secret).update(value).digest('hex');
function checkSignature(secret: string, actual: unknown, pieces: (string | null)[]): boolean {
  if (typeof actual !== 'string' || !/^[0-9a-f]{64}$/i.test(actual) || pieces.some((p) => p === null || p === '')) return false;
  return timingSafeEqual(Buffer.from(hmac(secret, pieces.join(':')), 'hex'), Buffer.from(actual, 'hex'));
}
function safeHttps(value: string | undefined): URL | null {
  try {
    const u = new URL(value || '');
    return u.protocol === 'https:' && !u.username && !u.password && !u.port && !u.search && !u.hash ? u : null;
  } catch { return null; }
}
function checkoutUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const u = new URL(value);
    if (u.origin === HOST && !u.username && !u.password && u.pathname.startsWith('/checkoutform/')) return u.href;
  } catch { /* provider URL malformed */ }
  return null;
}
export interface SandboxSettings {
  apiKey: string; secret: string; callbackBase: string; returnUrl: string; buyerId: string;
  buyer: Record<(typeof FIXTURE_FIELDS)[number], string>;
  sellers: Map<string, string>;
}
export function sandboxSettings(env = process.env): SandboxSettings | null {
  if (env.PAYMENT_MODE !== 'iyzico-sandbox' || env.NODE_ENV === 'production') return null;
  const key = env.IYZICO_SANDBOX_API_KEY?.trim();
  const secret = env.IYZICO_SANDBOX_SECRET_KEY?.trim();
  const callback = safeHttps(env.IYZICO_SANDBOX_CALLBACK_BASE);
  const site = safeHttps(env.WEB_URL);
  const buyerId = env.IYZICO_SANDBOX_BUYER_ID?.trim();
  if (!key?.startsWith('sandbox-') || !secret?.startsWith('sandbox-') || !callback ||
      !callback.pathname.endsWith('/api/v1/orders/payment-callback/') || !site || !buyerId || !validId(buyerId)) return null;
  try {
    const buyer: unknown = JSON.parse(env.IYZICO_SANDBOX_BUYER_JSON || '');
    const sellers: unknown = JSON.parse(env.IYZICO_SANDBOX_SUBMERCHANTS_JSON || '');
    if (!record(buyer) || !record(sellers) || !FIXTURE_FIELDS.every(k => typeof buyer[k] === 'string' && buyer[k].trim().length > 0)
      || typeof buyer.email !== 'string' || !buyer.email.endsWith('.test')) return null;
    const mapping = Object.entries(sellers);
    if (mapping.length === 0 || !mapping.every(([id, v]) => validId(id) && typeof v === 'string' && tokenPattern.test(v))) return null;
    return {
      apiKey: key, secret, callbackBase: callback.href, returnUrl: new URL('/musteri', site).href, buyerId,
      buyer: Object.fromEntries(FIXTURE_FIELDS.map(k => [k, buyer[k]])) as SandboxSettings['buyer'],
      sellers: new Map(mapping as [string, string][]),
    };
  } catch { return null; }
}
async function call(settings: SandboxSettings, path: string, data: Json, transport: typeof fetch): Promise<Json> {
  const body = JSON.stringify(data);
  const random = randomBytes(16).toString('hex');
  const hash = hmac(settings.secret, random + path + body);
  const authorization = 'IYZWSv2 ' + Buffer.from('apiKey:' + settings.apiKey + '&randomKey:' + random + '&signature:' + hash).toString('base64');
  try {
    const res = await transport(HOST + path, {
      method: 'POST', headers: { Authorization: authorization, 'Content-Type': 'application/json', 'x-iyzi-rnd': random },
      body, redirect: 'error', signal: AbortSignal.timeout(10000),
    });
    const out: unknown = await res.json();
    if (res.ok && record(out) && out.status === 'success') return out;
  } catch { /* sensitive upstream details never sent to client */ }
  throw new BadGatewayException('iyzico test hizmetinden doğrulanabilir yanıt alınamadı.');
}
export async function openSandbox(settings: SandboxSettings, input: {
  attempt: string; orderId: string; seller: string; title: string; gross: string; net: string;
}, transport = fetch) {
  const sellerKey = settings.sellers.get(input.seller);
  const gross = amount(input.gross);
  const net = amount(input.net);
  if (!sellerKey || !gross || !net || Number(gross) <= 0 || Number(net) <= 0 || Number(net) > Number(gross)) {
    throw new BadGatewayException('Satıcı test anahtarı veya test tutarı doğrulanamadı.');
  }
  const address = {
    contactName: settings.buyer.name + ' ' + settings.buyer.surname, address: settings.buyer.registrationAddress,
    city: settings.buyer.city, country: settings.buyer.country, zipCode: settings.buyer.zipCode,
  };
  const out = await call(settings, INIT, {
    locale: 'tr', conversationId: input.attempt, basketId: input.orderId, price: gross,
    paidPrice: gross, currency: 'TRY', paymentGroup: 'PRODUCT', callbackUrl: settings.callbackBase + input.attempt,
    enabledInstallments: [1], buyer: { ...settings.buyer, id: settings.buyerId, ip: '127.0.0.1' },
    shippingAddress: address, billingAddress: address,
    basketItems: [{ id: input.orderId, name: input.title, category1: 'Hizmet', itemType: 'VIRTUAL',
      price: gross, subMerchantKey: sellerKey, subMerchantPrice: net }],
  }, transport);
  const url = checkoutUrl(out.paymentPageUrl);
  if (out.conversationId !== input.attempt || !validSandboxToken(out.token) || !url ||
      !checkSignature(settings.secret, out.signature, [input.attempt, out.token])) {
    throw new BadGatewayException('iyzico test başlangıcı doğrulanamadı.');
  }
  const expire = Number(out.tokenExpireTime);
  const expiry = Number.isInteger(expire) && expire >= 60 && expire <= 3600 ? expire : 600;
  return { url, tokenHash: tokenDigest(out.token), expiry };
}
export async function retrieveSandbox(settings: SandboxSettings, input: {
  attempt: string; orderId: string; token: string; gross: string;
}, transport = fetch) {
  const out = await call(settings, DETAIL, { locale: 'tr', conversationId: input.attempt, token: input.token }, transport);
  const str = (v: unknown) => typeof v === 'string' ? v : null;
  if (out.token !== input.token || out.conversationId !== input.attempt || out.basketId !== input.orderId ||
      out.currency !== 'TRY' || amount(out.paidPrice) !== amount(input.gross) || amount(out.price) !== amount(input.gross) ||
      !checkSignature(settings.secret, out.signature, [str(out.paymentStatus), str(out.paymentId), 'TRY',
        input.orderId, input.attempt, amount(out.paidPrice), amount(out.price), input.token])) {
    throw new BadGatewayException('iyzico test sonucu doğrulanamadı.');
  }
  if (out.paymentStatus !== 'SUCCESS' || out.fraudStatus !== 1) return { status: 'TEST_NOT_APPROVED' as const };
  const items: unknown[] = Array.isArray(out.itemTransactions) ? out.itemTransactions : [];
  if (items.length !== 1 || !record(items[0]) || items[0].itemId !== input.orderId ||
      typeof items[0].paymentTransactionId !== 'string' || !items[0].paymentTransactionId) {
    throw new BadGatewayException('iyzico test işlem kalemi doğrulanamadı.');
  }
  return { status: 'TEST_VERIFIED' as const, transactionId: items[0].paymentTransactionId, paymentId: String(out.paymentId) };
}
