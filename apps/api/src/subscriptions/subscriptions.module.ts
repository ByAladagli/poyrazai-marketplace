import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Post,
  UseGuards,
} from '@nestjs/common';
import { requirePaymentSimulation } from '../payments/payment-mode';
import { desc, eq } from 'drizzle-orm';
import { IsInt, IsString, Max, Min } from 'class-validator';
import { UserRole } from '@marketplace/shared';
import { DatabaseService } from '../database/database.service';
import { coupons, plans, subscriptions } from '../database/schema';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RateLimit, RateLimitGuard } from '../common/guards/rate-limit.guard';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';

export class SubscribePlanDto {
  @IsString()
  planCode!: string;
}

export class CreateCouponDto {
  @IsString()
  code!: string;

  @IsInt()
  @Min(1)
  @Max(90)
  discountPercent!: number;

  @IsInt()
  @Min(1)
  maxUses!: number;
}

@Injectable()
export class SubscriptionsService {
  constructor(private readonly dbService: DatabaseService) {}

  async ensureDefaultPlans() {
    const existing = await this.dbService.db.select().from(plans);
    if (existing.length > 0) return existing;

    return this.dbService.db
      .insert(plans)
      .values([
        {
          code: 'FREE',
          name: 'Ücretsiz',
          monthlyPrice: '0.00',
          maxServices: 3,
          monthlyProposalCredits: 10,
          commissionDiscountRate: '0.00',
          allowsTeam: false,
        },
        {
          code: 'PRO',
          name: 'Pro Uzman',
          monthlyPrice: '299.00',
          maxServices: 20,
          monthlyProposalCredits: 100,
          commissionDiscountRate: '2.00',
          allowsTeam: false,
        },
        {
          code: 'AGENCY',
          name: 'Ajans & Firma',
          monthlyPrice: '799.00',
          maxServices: 100,
          monthlyProposalCredits: 500,
          commissionDiscountRate: '5.00',
          allowsTeam: true,
        },
      ])
      .returning();
  }

  async listPlans() {
    return this.ensureDefaultPlans();
  }

  async subscribe(userId: string, planCode: string) {
    await this.ensureDefaultPlans();
    const [plan] = await this.dbService.db
      .select()
      .from(plans)
      .where(eq(plans.code, planCode.toUpperCase()))
      .limit(1);
    if (!plan) throw new NotFoundException('Abonelik paketi bulunamadi.');

    if (Number(plan.monthlyPrice) > 0) requirePaymentSimulation();
    const renewsAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const [sub] = await this.dbService.db
      .insert(subscriptions)
      .values({
        userId,
        planId: plan.id,
        remainingCredits: plan.monthlyProposalCredits,
        status: 'ACTIVE',
        renewsAt,
      })
      .returning();

    return { subscription: sub, plan };
  }

  async getMySubscription(userId: string) {
    await this.ensureDefaultPlans();
    const [row] = await this.dbService.db
      .select({ subscription: subscriptions, plan: plans })
      .from(subscriptions)
      .innerJoin(plans, eq(plans.id, subscriptions.planId))
      .where(eq(subscriptions.userId, userId))
      .orderBy(desc(subscriptions.createdAt))
      .limit(1);

    if (!row || row.subscription.status !== 'ACTIVE') {
      const [freePlan] = await this.dbService.db
        .select()
        .from(plans)
        .where(eq(plans.code, 'FREE'))
        .limit(1);
      return { subscription: null, plan: freePlan || { code: 'FREE', name: 'Ücretsiz' }, isPremium: false };
    }

    const isPremium = row.plan.code === 'PRO' || row.plan.code === 'AGENCY';
    return { ...row, isPremium };
  }

  async createCoupon(dto: CreateCouponDto) {
    const [created] = await this.dbService.db
      .insert(coupons)
      .values({
        code: dto.code.trim().toUpperCase(),
        discountPercent: dto.discountPercent,
        maxUses: dto.maxUses,
      })
      .returning();
    return created;
  }

  async listCoupons() {
    return this.dbService.db.select().from(coupons).orderBy(desc(coupons.createdAt));
  }

  async validateCoupon(code: string) {
    const [coupon] = await this.dbService.db
      .select()
      .from(coupons)
      .where(eq(coupons.code, code.trim().toUpperCase()))
      .limit(1);
    if (!coupon || !coupon.isActive || coupon.usedCount >= coupon.maxUses) {
      throw new BadRequestException('Kupon gecersiz veya kullanim limiti dolmus.');
    }
    return coupon;
  }
}

@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly subService: SubscriptionsService) {}

  @Get('plans')
  plans() {
    return this.subService.listPlans();
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  mySub(@CurrentUser() user: AuthUser) {
    return this.subService.getMySubscription(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('subscribe')
  subscribe(@CurrentUser() user: AuthUser, @Body() dto: SubscribePlanDto) {
    return this.subService.subscribe(user.id, dto.planCode);
  }

  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE_MANAGER)
  @Get('coupons')
  listCoupons() {
    return this.subService.listCoupons();
  }

  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE_MANAGER)
  @Post('coupons')
  createCoupon(@Body() dto: CreateCouponDto) {
    return this.subService.createCoupon(dto);
  }

  @UseGuards(JwtAuthGuard, RateLimitGuard)
  @RateLimit(15, 60)
  @Post('coupons/validate')
  validateCoupon(@Body('code') code: string) {
    return this.subService.validateCoupon(code || '');
  }
}

@Module({
  controllers: [SubscriptionsController],
  providers: [SubscriptionsService],
  exports: [SubscriptionsService],
})
export class SubscriptionsModule {}
