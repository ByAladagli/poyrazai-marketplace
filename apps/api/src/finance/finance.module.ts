import { BadRequestException, Injectable, Module, NotFoundException } from '@nestjs/common';
import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { IsIn, IsNumberString, IsOptional, IsString, MinLength } from 'class-validator';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { requirePaymentSimulation, simulationEnabled } from '../payments/payment-mode';
import { randomUUID } from 'node:crypto';
import { UserRole } from '@marketplace/shared';
import { DatabaseService } from '../database/database.service';
import { ledgerAccounts, ledgerEntries, payments, payoutRequests } from '../database/schema';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';

export class RequestPayoutDto {
  @IsNumberString()
  amount!: string;

  @IsString()
  @MinLength(10)
  iban!: string;

  @IsString()
  @MinLength(2)
  accountHolder!: string;
}

export class ProcessPayoutDto {
  @IsIn(['PAID', 'REJECTED'])
  status!: 'PAID' | 'REJECTED';

  @IsOptional()
  @IsString()
  note?: string;
}

@Injectable()
export class FinanceService {
  constructor(private readonly dbService: DatabaseService) {}

  private async getOrCreateAccount(
    ownerId: string | null,
    accountType: string,
    currency = 'TRY',
  ) {
    const db = this.dbService.db;
    const condition = ownerId
      ? and(
          eq(ledgerAccounts.ownerId, ownerId),
          eq(ledgerAccounts.accountType, accountType),
          eq(ledgerAccounts.currency, currency),
        )
      : and(
          isNull(ledgerAccounts.ownerId),
          eq(ledgerAccounts.accountType, accountType),
          eq(ledgerAccounts.currency, currency),
        );

    const [existing] = await db.select().from(ledgerAccounts).where(condition).limit(1);
    if (existing) return existing;

    const [created] = await db
      .insert(ledgerAccounts)
      .values({ ownerId, accountType, currency })
      .returning();
    return created;
  }

  async recordEscrowPayment(params: {
    orderId: string;
    payerId: string;
    providerId: string;
    grossAmount: number;
    netProviderAmount: number;
    commissionAmount: number;
    currency?: string;
  }) {
    requirePaymentSimulation();
    const currency = params.currency || 'TRY';
    const txGroup = randomUUID();

    await this.dbService.db.insert(payments).values({
      orderId: params.orderId,
      payerId: params.payerId,
      amount: params.grossAmount.toFixed(2),
      currency,
      status: 'SUCCEEDED',
      externalPaymentId: `SIM-${txGroup.slice(0, 8)}`,
    });

    const escrowAcc = await this.getOrCreateAccount(null, 'PLATFORM_ESCROW', currency);
    const providerPendingAcc = await this.getOrCreateAccount(
      params.providerId,
      'PROVIDER_PENDING',
      currency,
    );

    await this.dbService.db.insert(ledgerEntries).values([
      {
        transactionGroupId: txGroup,
        accountId: escrowAcc.id,
        orderId: params.orderId,
        direction: 'CREDIT',
        amount: params.grossAmount.toFixed(2),
        currency,
        description: `Siparis tahsilati (Bloke/Escrow): ${params.grossAmount.toFixed(2)} ${currency}`,
      },
      {
        transactionGroupId: txGroup,
        accountId: providerPendingAcc.id,
        orderId: params.orderId,
        direction: 'CREDIT',
        amount: params.netProviderAmount.toFixed(2),
        currency,
        description: `Bekleyen hakedis: ${params.netProviderAmount.toFixed(2)} ${currency}`,
      },
    ]);

    return { transactionGroupId: txGroup };
  }

  async releaseOrderPayout(params: {
    orderId: string;
    providerId: string;
    grossAmount: number;
    netProviderAmount: number;
    commissionAmount: number;
    currency?: string;
  }) {
    requirePaymentSimulation();
    const currency = params.currency || 'TRY';
    const txGroup = randomUUID();

    const escrowAcc = await this.getOrCreateAccount(null, 'PLATFORM_ESCROW', currency);
    const platformCommAcc = await this.getOrCreateAccount(null, 'PLATFORM_COMMISSION', currency);
    const providerPendingAcc = await this.getOrCreateAccount(
      params.providerId,
      'PROVIDER_PENDING',
      currency,
    );
    const providerAvailableAcc = await this.getOrCreateAccount(
      params.providerId,
      'PROVIDER_AVAILABLE',
      currency,
    );

    await this.dbService.db.insert(ledgerEntries).values([
      {
        transactionGroupId: txGroup,
        accountId: escrowAcc.id,
        orderId: params.orderId,
        direction: 'DEBIT',
        amount: params.grossAmount.toFixed(2),
        currency,
        description: 'Siparis tamamlandi - Escrow cozumu',
      },
      {
        transactionGroupId: txGroup,
        accountId: providerPendingAcc.id,
        orderId: params.orderId,
        direction: 'DEBIT',
        amount: params.netProviderAmount.toFixed(2),
        currency,
        description: 'Bekleyen hakedis kullanilabilir bakiyeye aktarildi',
      },
      {
        transactionGroupId: txGroup,
        accountId: providerAvailableAcc.id,
        orderId: params.orderId,
        direction: 'CREDIT',
        amount: params.netProviderAmount.toFixed(2),
        currency,
        description: `Siparis hakedisi: ${params.netProviderAmount.toFixed(2)} ${currency}`,
      },
      {
        transactionGroupId: txGroup,
        accountId: platformCommAcc.id,
        orderId: params.orderId,
        direction: 'CREDIT',
        amount: params.commissionAmount.toFixed(2),
        currency,
        description: `Platform komisyonu: ${params.commissionAmount.toFixed(2)} ${currency}`,
      },
    ]);

    return { transactionGroupId: txGroup };
  }

  async refundOrderEscrow(params: {
    orderId: string;
    providerId: string;
    grossAmount: number;
    netProviderAmount: number;
    currency?: string;
  }) {
    requirePaymentSimulation();
    const currency = params.currency || 'TRY';
    const txGroup = randomUUID();

    const escrowAcc = await this.getOrCreateAccount(null, 'PLATFORM_ESCROW', currency);
    const providerPendingAcc = await this.getOrCreateAccount(
      params.providerId,
      'PROVIDER_PENDING',
      currency,
    );

    await this.dbService.db
      .update(payments)
      .set({ status: 'REFUNDED' })
      .where(eq(payments.orderId, params.orderId));

    await this.dbService.db.insert(ledgerEntries).values([
      {
        transactionGroupId: txGroup,
        accountId: escrowAcc.id,
        orderId: params.orderId,
        direction: 'DEBIT',
        amount: params.grossAmount.toFixed(2),
        currency,
        description: `Uyusmazlik/Iptal iadesi: ${params.grossAmount.toFixed(2)} ${currency}`,
      },
      {
        transactionGroupId: txGroup,
        accountId: providerPendingAcc.id,
        orderId: params.orderId,
        direction: 'DEBIT',
        amount: params.netProviderAmount.toFixed(2),
        currency,
        description: 'Iade nedeniyle bekleyen hakedis iptal edildi',
      },
    ]);

    return { transactionGroupId: txGroup };
  }

  private async getAccountBalance(accountId: string): Promise<number> {
    const rows = await this.dbService.db
      .select({
        direction: ledgerEntries.direction,
        total: sql<string>`COALESCE(SUM(${ledgerEntries.amount}), 0)`,
      })
      .from(ledgerEntries)
      .where(eq(ledgerEntries.accountId, accountId))
      .groupBy(ledgerEntries.direction);

    let credit = 0;
    let debit = 0;
    for (const r of rows) {
      if (r.direction === 'CREDIT') credit = Number(r.total);
      if (r.direction === 'DEBIT') debit = Number(r.total);
    }
    return Number((credit - debit).toFixed(2));
  }

  async getProviderWallet(providerId: string) {
    const pendingAcc = await this.getOrCreateAccount(providerId, 'PROVIDER_PENDING');
    const availableAcc = await this.getOrCreateAccount(providerId, 'PROVIDER_AVAILABLE');

    const pendingBalance = await this.getAccountBalance(pendingAcc.id);
    const availableBalance = await this.getAccountBalance(availableAcc.id);

    const recentEntries = await this.dbService.db
      .select()
      .from(ledgerEntries)
      .where(eq(ledgerEntries.accountId, availableAcc.id))
      .orderBy(desc(ledgerEntries.createdAt))
      .limit(20);

    return {
      currency: 'TRY',
      payoutEnabled: simulationEnabled(),
      simulation: true,
      pendingBalance,
      availableBalance,
      totalEarnings: Number((pendingBalance + availableBalance).toFixed(2)),
      recentEntries,
    };
  }

  async getPlatformFinanceSummary() {
    const escrowAcc = await this.getOrCreateAccount(null, 'PLATFORM_ESCROW');
    const commAcc = await this.getOrCreateAccount(null, 'PLATFORM_COMMISSION');

    return {
      currency: 'TRY',
      escrowBalance: await this.getAccountBalance(escrowAcc.id),
      totalCommissionRevenue: await this.getAccountBalance(commAcc.id),
    };
  }

  async requestPayout(providerId: string, dto: RequestPayoutDto) {
    requirePaymentSimulation();
    const requestedAmount = Number(dto.amount);
    if (!Number.isFinite(requestedAmount) || requestedAmount < 50) {
      throw new BadRequestException('Minimum cekim tutari 50.00 TL olmalidir.');
    }

    const availableAcc = await this.getOrCreateAccount(providerId, 'PROVIDER_AVAILABLE');

    return this.dbService.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT id FROM ledger_accounts WHERE id = ${availableAcc.id} FOR UPDATE`);

      const rows = await tx
        .select({
          direction: ledgerEntries.direction,
          total: sql<string>`COALESCE(SUM(${ledgerEntries.amount}), 0)`,
        })
        .from(ledgerEntries)
        .where(eq(ledgerEntries.accountId, availableAcc.id))
        .groupBy(ledgerEntries.direction);

      let credit = 0;
      let debit = 0;
      for (const r of rows) {
        if (r.direction === 'CREDIT') credit = Number(r.total);
        if (r.direction === 'DEBIT') debit = Number(r.total);
      }
      const availableBalance = Number((credit - debit).toFixed(2));
      if (availableBalance < requestedAmount) {
        throw new BadRequestException(
          `Yetersiz cekilebilir bakiye. Mevcut: ${availableBalance.toFixed(2)} TL`,
        );
      }

      const txGroup = randomUUID();
      await tx.insert(ledgerEntries).values({
        transactionGroupId: txGroup,
        accountId: availableAcc.id,
        direction: 'DEBIT',
        amount: requestedAmount.toFixed(2),
        currency: 'TRY',
        description: `Para cekme talebi (${dto.iban.slice(0, 8)}...)`,
      });

      const [created] = await tx
        .insert(payoutRequests)
        .values({
          providerId,
          amount: requestedAmount.toFixed(2),
          currency: 'TRY',
          iban: dto.iban.trim(),
          accountHolder: dto.accountHolder.trim(),
          status: 'PENDING',
        })
        .returning();

      return created;
    });
  }

  async getMyPayouts(providerId: string) {
    return this.dbService.db
      .select()
      .from(payoutRequests)
      .where(eq(payoutRequests.providerId, providerId))
      .orderBy(desc(payoutRequests.createdAt))
      .limit(30);
  }

  async listAllPayouts() {
    return this.dbService.db
      .select()
      .from(payoutRequests)
      .orderBy(desc(payoutRequests.createdAt))
      .limit(50);
  }

  async processPayout(payoutId: string, dto: ProcessPayoutDto) {
    requirePaymentSimulation();
    const [existing] = await this.dbService.db
      .select()
      .from(payoutRequests)
      .where(eq(payoutRequests.id, payoutId))
      .limit(1);
    if (!existing) throw new NotFoundException('Para cekme talebi bulunamadi.');
    if (existing.status !== 'PENDING') {
      throw new BadRequestException('Bu talep zaten sonuclandirilmis.');
    }

    if (dto.status === 'REJECTED') {
      const availableAcc = await this.getOrCreateAccount(existing.providerId, 'PROVIDER_AVAILABLE');
      await this.dbService.db.insert(ledgerEntries).values({
        transactionGroupId: randomUUID(),
        accountId: availableAcc.id,
        direction: 'CREDIT',
        amount: existing.amount,
        currency: existing.currency,
        description: `Reddedilen cekim talebi iadesi (${existing.id.slice(0, 8)})`,
      });
    }

    const [updated] = await this.dbService.db
      .update(payoutRequests)
      .set({
        status: dto.status,
        note: dto.note || null,
        processedAt: new Date(),
      })
      .where(eq(payoutRequests.id, payoutId))
      .returning();

    return updated;
  }
}

@Controller('finance')
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  @Get('rates')
  rates() {
    return {
      base: 'TRY',
      rates: {
        TRY: 1,
        USD: 0.028,
        EUR: 0.026,
      },
      updatedAt: new Date().toISOString(),
    };
  }

  @UseGuards(JwtAuthGuard)
  @Get('wallet/me')
  myWallet(@CurrentUser() user: AuthUser) {
    return this.financeService.getProviderWallet(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE_MANAGER)
  @Get('summary')
  summary() {
    return this.financeService.getPlatformFinanceSummary();
  }

  @UseGuards(JwtAuthGuard)
  @Post('payouts')
  requestPayout(@CurrentUser() user: AuthUser, @Body() dto: RequestPayoutDto) {
    return this.financeService.requestPayout(user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('payouts/me')
  myPayouts(@CurrentUser() user: AuthUser) {
    return this.financeService.getMyPayouts(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE_MANAGER)
  @Get('payouts')
  listPayouts() {
    return this.financeService.listAllPayouts();
  }

  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE_MANAGER)
  @Patch('payouts/:id')
  processPayout(@Param('id') id: string, @Body() dto: ProcessPayoutDto) {
    return this.financeService.processPayout(id, dto);
  }
}

@Module({
  controllers: [FinanceController],
  providers: [FinanceService],
  exports: [FinanceService],
})
export class FinanceModule {}
