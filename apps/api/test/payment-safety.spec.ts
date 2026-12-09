import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { requirePaymentSimulation, simulationEnabled } from '../src/payments/payment-mode';
import { openSandbox, retrieveSandbox, sandboxSettings, tokenDigest } from '../src/payments/iyzico-sandbox';

const buyerId = '92a3410a-2a67-43c0-9722-4c59a9f36a24';
const sellerId = '5d1c6510-865f-48ae-851a-a022a5a82f1d';
const attempt = 'cb4368c0-fc36-424e-80a2-5ed31a24ef60';
const orderId = 'a3b19989-dbb6-4f6e-898b-48f328140c01';
const token = '49d22328-8bbd-4da8-a73e-4c928fb09bb0';
const fixture = {
  NODE_ENV: 'test', PAYMENT_MODE: 'iyzico-sandbox',
  WEB_URL: 'https://staging.example.test',
  IYZICO_SANDBOX_API_KEY: 'sandbox-api-example',
  IYZICO_SANDBOX_SECRET_KEY: 'sandbox-secret-example',
  IYZICO_SANDBOX_CALLBACK_BASE: 'https://staging.example.test/api/v1/orders/payment-callback/',
  IYZICO_SANDBOX_BUYER_ID: buyerId,
  IYZICO_SANDBOX_BUYER_JSON: JSON.stringify({
    name: 'Test', surname: 'Alıcı', identityNumber: '11111111111', email: 'buyer@example.test', gsmNumber: '+905350000000',
    registrationAddress: 'Test caddesi', city: 'Istanbul', country: 'Turkey', zipCode: '34732',
  }),
  IYZICO_SANDBOX_SUBMERCHANTS_JSON: JSON.stringify({ [sellerId]: 'submerchant-test-mapping' }),
};
const config = sandboxSettings(fixture)!;
const sign = (parts: unknown[]) => createHmac('sha256', config.secret).update(parts.join(':')).digest('hex');
const init = { attempt, orderId, seller: sellerId, title: 'Sandbox', gross: '1250.50', net: '1000.40' };
const detail = { attempt, orderId, token, gross: '1250.50' };
const result = {
  status: 'success', paymentStatus: 'SUCCESS', paymentId: '12345678', currency: 'TRY', basketId: orderId,
  conversationId: attempt, paidPrice: 1250.5, price: '1250.50', token, fraudStatus: 1,
  itemTransactions: [{ itemId: orderId, paymentTransactionId: '8521391' }],
  signature: sign(['SUCCESS', '12345678', 'TRY', orderId, attempt, '1250.5', '1250.5', token]),
};

describe('Payment preparation safety', () => {
  it('closes simulated money in production and hosted test is also unavailable in production', () => {
    expect(simulationEnabled({})).toBe(false);
    expect(simulationEnabled({ NODE_ENV: 'production', PAYMENT_MODE: 'test-simulation' })).toBe(false);
    expect(simulationEnabled({ NODE_ENV: 'test', PAYMENT_MODE: 'test-simulation' })).toBe(true);
    expect(() => requirePaymentSimulation({ NODE_ENV: 'production' })).toThrow();
    expect(sandboxSettings({ ...fixture, NODE_ENV: 'production' })).toBeNull();
    expect(sandboxSettings({ ...fixture, IYZICO_SANDBOX_API_KEY: 'production-key' })).toBeNull();
    expect(sandboxSettings({ ...fixture, IYZICO_SANDBOX_SUBMERCHANTS_JSON: '{}' })).toBeNull();
  });

  it('signs the raw hosted request with submerchant values and validates signed initialization', async () => {
    const transport = vi.fn<typeof fetch>().mockImplementation(async (address, opts) => {
      const u = new URL(String(address));
      const body = JSON.parse(String(opts?.body));
      expect(u.origin).toBe('https://sandbox-api.iyzipay.com');
      expect(body.paymentGroup).toBe('PRODUCT');
      expect(body.basketItems[0]).toMatchObject({ subMerchantKey: 'submerchant-test-mapping', subMerchantPrice: '1000.4' });
      const headers = new Headers(opts?.headers);
      const rnd = headers.get('x-iyzi-rnd');
      const auth = Buffer.from(headers.get('Authorization')!.split(' ')[1], 'base64').toString('utf8');
      expect(auth).toContain(createHmac('sha256', config.secret).update(rnd + u.pathname + opts?.body).digest('hex'));
      return Response.json({ status: 'success', conversationId: attempt, token, tokenExpireTime: 600,
        paymentPageUrl: 'https://sandbox-api.iyzipay.com/checkoutform/test', signature: sign([attempt, token]) });
    });
    await expect(openSandbox(config, init, transport)).resolves.toMatchObject({ tokenHash: tokenDigest(token), expiry: 600 });
    await expect(openSandbox(config, { ...init, seller: buyerId }, transport)).rejects.toThrow();
    expect(transport).toHaveBeenCalledTimes(1);
    transport.mockResolvedValueOnce(Response.json({ status: 'success', conversationId: attempt, token,
      paymentPageUrl: 'https://checkout.invalid/checkoutform/test', signature: sign([attempt, token]) }));
    await expect(openSandbox(config, init, transport)).rejects.toThrow();
  });

  it('requires a valid signature, exact amount, currency, basket, payment transaction and fraud clearance', async () => {
    const transport = vi.fn<typeof fetch>();
    transport.mockResolvedValueOnce(Response.json(result));
    await expect(retrieveSandbox(config, detail, transport)).resolves.toEqual({
      status: 'TEST_VERIFIED', transactionId: '8521391', paymentId: '12345678',
    });
    transport.mockResolvedValueOnce(Response.json({ ...result, fraudStatus: 0 }));
    await expect(retrieveSandbox(config, detail, transport)).resolves.toEqual({ status: 'TEST_NOT_APPROVED' });
    transport.mockResolvedValueOnce(Response.json({ ...result, signature: '0'.repeat(64) }));
    await expect(retrieveSandbox(config, detail, transport)).rejects.toThrow();
    transport.mockResolvedValueOnce(Response.json(result));
    await expect(retrieveSandbox(config, { ...detail, gross: '123.00' }, transport)).rejects.toThrow();
    transport.mockResolvedValueOnce(Response.json({ ...result, itemTransactions: [] }));
    await expect(retrieveSandbox(config, detail, transport)).rejects.toThrow();
  });
});
