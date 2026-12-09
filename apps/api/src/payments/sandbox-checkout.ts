import { BadRequestException, ConflictException, Controller, ForbiddenException, Get, Injectable, NotFoundException, Param, Post, Body, Res, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service';
import { orders } from '../database/schema';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { RateLimit, RateLimitGuard } from '../common/guards/rate-limit.guard';
import { sandboxAttempts } from './checkout.schema';
import { openSandbox, retrieveSandbox, sandboxSettings, tokenDigest, validId, validSandboxToken } from './iyzico-sandbox';

@Injectable()
export class SandboxCheckoutService {
  constructor(private readonly database: DatabaseService) {}
  private config() {
    const s = sandboxSettings();
    if (!s) throw new ServiceUnavailableException('iyzico test ödemesi kapalı. Canlı tahsilat yapılmaz.');
    return s;
  }

  mode(user: string) {
    return { mode: sandboxSettings()?.buyerId === user ? 'IYZICO_SANDBOX' : 'DISABLED' };
  }

  private async owned(orderId: string, customer: string) {
    if (!validId(orderId)) throw new NotFoundException('Sipariş bulunamadı.');
    const [order] = await this.database.db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    if (!order || order.customerId !== customer) throw new NotFoundException('Sipariş bulunamadı.');
    return order;
  }

  async start(orderId: string, customer: string) {
    const s = this.config();
    if (s.buyerId !== customer) throw new ForbiddenException('Bu hesap iyzico test alıcısı değil.');
    const order = await this.owned(orderId, customer);
    if (order.status !== 'CREATED' || order.currency !== 'TRY') throw new ConflictException('Sipariş test ödemesine uygun değil.');
    if (!s.sellers.has(order.providerId)) throw new ConflictException('Satıcının iyzico test alt üye anahtarı tanımlanmamış.');
    const db = this.database.db;
    const attempt = randomUUID();
    const [reservation] = await db.insert(sandboxAttempts)
      .values({ orderId, id: attempt, phase: 'RESERVED' }).onConflictDoNothing().returning({ id: sandboxAttempts.id });
    if (!reservation) {
      const [existing] = await db.select().from(sandboxAttempts).where(eq(sandboxAttempts.orderId, orderId)).limit(1);
      if (existing?.phase === 'PENDING' && existing.url && existing.expiresAt && existing.expiresAt.getTime() > Date.now()) {
        return { mode: 'IYZICO_SANDBOX', checkoutUrl: existing.url };
      }
      throw new ConflictException('Bu sipariş için test girişimi zaten kayıtlı; durumu kontrol edin.');
    }
    try {
      const session = await openSandbox(s, {
        attempt, orderId, title: order.title, seller: order.providerId, gross: order.grossAmount, net: order.netProviderAmount,
      });
      await db.update(sandboxAttempts).set({
        phase: 'PENDING', url: session.url, tokenHash: session.tokenHash,
        expiresAt: new Date(Date.now() + session.expiry * 1000), updatedAt: new Date(),
      }).where(eq(sandboxAttempts.id, attempt));
      return { mode: 'IYZICO_SANDBOX', checkoutUrl: session.url };
    } catch (err) {
      await db.update(sandboxAttempts).set({ phase: 'ERROR', updatedAt: new Date() }).where(eq(sandboxAttempts.id, attempt));
      throw err;
    }
  }

  async status(orderId: string, customer: string) {
    await this.owned(orderId, customer);
    const [row] = await this.database.db.select({
      phase: sandboxAttempts.phase, updatedAt: sandboxAttempts.updatedAt,
    }).from(sandboxAttempts).where(eq(sandboxAttempts.orderId, orderId)).limit(1);
    return { mode: this.mode(customer).mode, phase: row?.phase || 'NOT_STARTED', updatedAt: row?.updatedAt || null };
  }

  async callback(attempt: string, token: unknown) {
    const s = this.config();
    if (!validId(attempt) || !validSandboxToken(token)) throw new BadRequestException('Geçersiz ödeme isteği.');
    const db = this.database.db;
    const [row] = await db.select().from(sandboxAttempts).where(eq(sandboxAttempts.id, attempt)).limit(1);
    if (!row || !row.tokenHash || row.tokenHash !== tokenDigest(token)) throw new NotFoundException('Test ödeme oturumu bulunamadı.');
    const returnUrl = new URL(s.returnUrl);
    returnUrl.searchParams.set('odemeTest', row.orderId);
    if (row.phase !== 'PENDING') return returnUrl.href;
    const [order] = await db.select().from(orders).where(eq(orders.id, row.orderId)).limit(1);
    if (!order || order.customerId !== s.buyerId || !s.sellers.has(order.providerId)) throw new NotFoundException('Test ödeme oturumu bulunamadı.');
    const result = await retrieveSandbox(s, { attempt, orderId: order.id, token, gross: order.grossAmount });
    await db.update(sandboxAttempts).set({
      phase: result.status, paymentId: result.paymentId ?? null, transactionId: result.transactionId ?? null, url: null, updatedAt: new Date(),
    }).where(and(eq(sandboxAttempts.id, attempt), eq(sandboxAttempts.phase, 'PENDING')));
    // Sandbox result is never posted to the real order ledger and never starts work.
    return returnUrl.href;
  }
}

@Controller('orders')
export class SandboxCheckoutController {
  constructor(private readonly checkout: SandboxCheckoutService) {}
  @UseGuards(JwtAuthGuard)
  @Get('checkout-mode')
  mode(@CurrentUser() user: AuthUser) { return this.checkout.mode(user.id); }

  @UseGuards(JwtAuthGuard, RateLimitGuard)
  @RateLimit(8, 60)
  @Post(':id/checkout')
  start(@Param('id') id: string, @CurrentUser() user: AuthUser) { return this.checkout.start(id, user.id); }

  @UseGuards(JwtAuthGuard)
  @Get(':id/checkout')
  status(@Param('id') id: string, @CurrentUser() user: AuthUser) { return this.checkout.status(id, user.id); }

  @UseGuards(RateLimitGuard)
  @RateLimit(30, 60)
  @Post('payment-callback/:attempt')
  async callback(@Param('attempt') attempt: string, @Body() body: { token?: unknown }, @Res() response: Response) {
    return response.redirect(303, await this.checkout.callback(attempt, body?.token));
  }
}
