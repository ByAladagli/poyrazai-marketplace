import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { and, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { IsArray, IsBoolean, IsEnum, IsObject, IsOptional, IsString, IsUUID } from 'class-validator';
import { OrderStatus, PurchaseModel } from '@marketplace/shared';
import { DatabaseService } from '../database/database.service';
import {
  categories,
  coupons,
  deliveries,
  orderEvents,
  orders,
  profiles,
  proposals,
  requestMatches,
  revisions,
  servicePackages,
  serviceRequests,
  services,
  projects,
} from '../database/schema';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { FinanceModule, FinanceService } from '../finance/finance.module';
import { SandboxCheckoutController, SandboxCheckoutService } from '../payments/sandbox-checkout';
import { requirePaymentSimulation } from '../payments/payment-mode';
import { NotificationsService } from '../notifications/notifications.module';

export class CreateOrderDto {
  @IsEnum(PurchaseModel)
  purchaseModel!: PurchaseModel;

  @IsUUID()
  sourceId!: string; // packageId | proposalId | matchId

  @IsOptional()
  @IsArray()
  selectedExtraKeys?: string[];

  @IsOptional()
  @IsString()
  couponCode?: string;

  @IsOptional()
  @IsObject()
  requirementsAnswers?: Record<string, unknown>;
}

export class DeliverOrderDto {
  @IsString()
  message!: string;

  @IsOptional()
  @IsArray()
  fileUrls?: string[];

  @IsOptional()
  @IsBoolean()
  isFinal?: boolean;
}

export class RequestRevisionDto {
  @IsString()
  reason!: string;
}

@Injectable()
export class OrdersService {
  constructor(
    private readonly dbService: DatabaseService,
    private readonly financeService: FinanceService,
    private readonly notifications: NotificationsService,
  ) {}

  async createOrder(customerId: string, dto: CreateOrderDto) {
    const db = this.dbService.db;
    let providerId = '';
    let categoryId = '';
    let title = '';
    let grossAmount = 0;
    let revisionLimit = 1;
    let deliveryDays = 3;
    let selectedExtras: { key: string; title: string; price: string }[] = [];

    if (dto.purchaseModel === PurchaseModel.SERVICE_PACKAGE) {
      const [pkg] = await db
        .select()
        .from(servicePackages)
        .where(eq(servicePackages.id, dto.sourceId))
        .limit(1);
      if (!pkg) throw new NotFoundException('Hizmet paketi bulunamadi.');

      const [srv] = await db.select().from(services).where(eq(services.id, pkg.serviceId)).limit(1);
      if (!srv || srv.status !== 'ACTIVE') {
        throw new BadRequestException('Hizmet ilani aktif degil.');
      }
      if (srv.providerId === customerId) {
        throw new BadRequestException('Kendi hizmetinizi satin alamazsiniz.');
      }

      providerId = srv.providerId;
      categoryId = srv.categoryId;
      title = `${srv.title} (${pkg.title})`;
      grossAmount = Number(pkg.price);
      if (dto.selectedExtraKeys && dto.selectedExtraKeys.length > 0) {
        const extraMap = new Map((srv.extras || []).map((e) => [e.key, e]));
        for (const k of dto.selectedExtraKeys) {
          const ex = extraMap.get(k);
          if (ex) {
            selectedExtras.push(ex);
            grossAmount += Number(ex.price);
          }
        }
      }
      revisionLimit = pkg.revisionLimit;
      deliveryDays = pkg.deliveryDays;
    } else if (dto.purchaseModel === PurchaseModel.PROJECT_PROPOSAL) {
      const [prop] = await db.select().from(proposals).where(eq(proposals.id, dto.sourceId)).limit(1);
      if (!prop || prop.status !== 'ACCEPTED') {
        throw new BadRequestException('Sadece kabul edilmis teklifler siparise donusturulebilir.');
      }
      const [proj] = await db.select().from(projects).where(eq(projects.id, prop.projectId)).limit(1);
      if (!proj || proj.customerId !== customerId) {
        throw new ForbiddenException('Bu proje uzerinden siparis olusturma yetkiniz yok.');
      }
      if (prop.providerId === customerId) {
        throw new BadRequestException('Kendi teklifiniz uzerinden siparis olusturamazsiniz.');
      }
      const existingPropOrder = await db
        .select({ id: orders.id })
        .from(orders)
        .where(
          and(
            eq(orders.purchaseModel, PurchaseModel.PROJECT_PROPOSAL),
            eq(orders.sourceId, dto.sourceId),
          ),
        )
        .limit(1);
      if (existingPropOrder.length > 0) {
        throw new BadRequestException('Bu kabul edilmis teklif icin zaten siparis olusturulmus.');
      }

      providerId = prop.providerId;
      categoryId = proj.categoryId;
      title = proj.title;
      grossAmount = Number(prop.price);
      deliveryDays = prop.deliveryDays;
    } else if (dto.purchaseModel === PurchaseModel.SERVICE_REQUEST) {
      const [match] = await db
        .select()
        .from(requestMatches)
        .where(eq(requestMatches.id, dto.sourceId))
        .limit(1);
      if (!match || match.status !== 'ACCEPTED' || !match.quotedPrice) {
        throw new BadRequestException('Sadece secilmis uzman teklifleri siparise donusturulebilir.');
      }
      const [reqRow] = await db
        .select()
        .from(serviceRequests)
        .where(eq(serviceRequests.id, match.requestId))
        .limit(1);
      if (!reqRow || reqRow.customerId !== customerId) {
        throw new ForbiddenException('Bu talep uzerinden siparis olusturma yetkiniz yok.');
      }
      if (match.providerId === customerId) {
        throw new BadRequestException('Kendi eslesmeniz uzerinden siparis olusturamazsiniz.');
      }
      const existingReqOrder = await db
        .select({ id: orders.id })
        .from(orders)
        .where(
          and(
            eq(orders.purchaseModel, PurchaseModel.SERVICE_REQUEST),
            eq(orders.sourceId, dto.sourceId),
          ),
        )
        .limit(1);
      if (existingReqOrder.length > 0) {
        throw new BadRequestException('Bu secilmis teklif icin zaten siparis olusturulmus.');
      }

      providerId = match.providerId;
      categoryId = reqRow.categoryId;
      title = reqRow.title;
      grossAmount = Number(match.quotedPrice);
      deliveryDays = match.estimatedDays || 3;
    }

    const [cat] = await db
      .select({ commissionRate: categories.commissionRate })
      .from(categories)
      .where(eq(categories.id, categoryId))
      .limit(1);

    if (dto.couponCode && dto.couponCode.trim()) {
      const normalizedCode = dto.couponCode.trim().toUpperCase();
      const [coupon] = await db
        .select()
        .from(coupons)
        .where(eq(coupons.code, normalizedCode))
        .limit(1);
      if (!coupon || !coupon.isActive || coupon.usedCount >= coupon.maxUses) {
        throw new BadRequestException('Kupon gecersiz veya kullanim limiti dolmus.');
      }
      grossAmount = Number(((grossAmount * (100 - coupon.discountPercent)) / 100).toFixed(2));
      await db
        .update(coupons)
        .set({ usedCount: coupon.usedCount + 1 })
        .where(eq(coupons.id, coupon.id));
    }

    const commissionRate = Number(cat?.commissionRate || 15);
    const commissionAmount = Number(((grossAmount * commissionRate) / 100).toFixed(2));
    const netProviderAmount = Number((grossAmount - commissionAmount).toFixed(2));
    const orderNumber = `ORD-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
    const dueAt = new Date(Date.now() + deliveryDays * 24 * 60 * 60 * 1000);

    const [order] = await db
      .insert(orders)
      .values({
        orderNumber,
        purchaseModel: dto.purchaseModel,
        sourceId: dto.sourceId,
        categoryId,
        customerId,
        providerId,
        title,
        grossAmount: grossAmount.toFixed(2),
        commissionRate: commissionRate.toFixed(2),
        commissionAmount: commissionAmount.toFixed(2),
        netProviderAmount: netProviderAmount.toFixed(2),
        revisionLimit,
        selectedExtras,
        requirementsAnswers: dto.requirementsAnswers || {},
        status: OrderStatus.CREATED,
        dueAt,
      })
      .returning();

    await db.insert(orderEvents).values({
      orderId: order.id,
      actorId: customerId,
      fromStatus: null,
      toStatus: OrderStatus.CREATED,
      note: 'Siparis olusturuldu',
    });

    return order;
  }

  async payAndVerifyOrder(orderId: string, customerId: string) {
    requirePaymentSimulation();
    const [order] = await this.dbService.db
      .select()
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);
    if (!order) throw new NotFoundException('Siparis bulunamadi.');
    if (order.customerId !== customerId) {
      throw new ForbiddenException('Sadece siparis sahibi odeme yapabilir.');
    }
    if (order.status !== OrderStatus.CREATED && order.status !== OrderStatus.PAYMENT_PENDING) {
      throw new BadRequestException('Siparis odeme asamasinda degil.');
    }

    await this.financeService.recordEscrowPayment({
      orderId: order.id,
      payerId: customerId,
      providerId: order.providerId,
      grossAmount: Number(order.grossAmount),
      netProviderAmount: Number(order.netProviderAmount),
      commissionAmount: Number(order.commissionAmount),
      currency: order.currency,
    });

    const [updated] = await this.dbService.db
      .update(orders)
      .set({ status: OrderStatus.IN_PROGRESS, updatedAt: new Date() })
      .where(eq(orders.id, order.id))
      .returning();

    await this.dbService.db.insert(orderEvents).values([
      {
        orderId: order.id,
        actorId: customerId,
        fromStatus: order.status,
        toStatus: OrderStatus.PAYMENT_VERIFIED,
        note: 'Odeme dogrulandi ve escrow hesabina alindi',
      },
      {
        orderId: order.id,
        actorId: customerId,
        fromStatus: OrderStatus.PAYMENT_VERIFIED,
        toStatus: OrderStatus.IN_PROGRESS,
        note: 'Hizmet veren bilgilendirildi, is basladi',
      },
    ]);

    await this.notifications.notify(order.providerId, {
      title: 'Yeni Sipariş Aldınız!',
      body: `${order.orderNumber} — ${order.title} (₺${order.netProviderAmount} net hakediş)`,
      linkUrl: '/freelancer',
    });

    return updated;
  }

  async deliverOrder(orderId: string, providerId: string, dto: DeliverOrderDto) {
    const [order] = await this.dbService.db
      .select()
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);
    if (!order) throw new NotFoundException('Siparis bulunamadi.');
    if (order.providerId !== providerId) {
      throw new ForbiddenException('Sadece hizmet veren teslimat gonderebilir.');
    }
    if (order.status !== OrderStatus.IN_PROGRESS && order.status !== OrderStatus.REVISION_REQUESTED) {
      throw new BadRequestException('Siparis teslimat asamasinda degil.');
    }

    const [delivery] = await this.dbService.db
      .insert(deliveries)
      .values({
        orderId: order.id,
        providerId,
        message: dto.message,
        fileUrls: dto.fileUrls || [],
        isFinal: dto.isFinal ?? true,
      })
      .returning();

    const nextStatus = dto.isFinal === false ? OrderStatus.MILESTONE_DELIVERED : OrderStatus.DELIVERED;
    const [updated] = await this.dbService.db
      .update(orders)
      .set({ status: nextStatus, updatedAt: new Date() })
      .where(eq(orders.id, order.id))
      .returning();

    await this.dbService.db.insert(orderEvents).values({
      orderId: order.id,
      actorId: providerId,
      fromStatus: order.status,
      toStatus: nextStatus,
      note: 'Teslimat gonderildi',
    });

    await this.notifications.notify(order.customerId, {
      title: 'Siparişiniz Teslim Edildi',
      body: `${order.orderNumber} — İnceleyip onaylayabilir veya revizyon isteyebilirsiniz.`,
      linkUrl: '/musteri',
    });

    return { order: updated, delivery };
  }

  async requestRevision(orderId: string, customerId: string, dto: RequestRevisionDto) {
    const [order] = await this.dbService.db
      .select()
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);
    if (!order) throw new NotFoundException('Siparis bulunamadi.');
    if (order.customerId !== customerId) {
      throw new ForbiddenException('Sadece musteri revizyon isteyebilir.');
    }
    if (order.status !== OrderStatus.DELIVERED && order.status !== OrderStatus.IN_REVIEW) {
      throw new BadRequestException('Revizyon sadece teslim edilmis siparislerde istenebilir.');
    }
    if (order.revisionsUsed >= order.revisionLimit) {
      throw new BadRequestException('Paketteki revizyon hakkiniz doldu.');
    }

    await this.dbService.db.insert(revisions).values({
      orderId: order.id,
      customerId,
      reason: dto.reason,
    });

    const [updated] = await this.dbService.db
      .update(orders)
      .set({
        status: OrderStatus.REVISION_REQUESTED,
        revisionsUsed: order.revisionsUsed + 1,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, order.id))
      .returning();

    await this.dbService.db.insert(orderEvents).values({
      orderId: order.id,
      actorId: customerId,
      fromStatus: order.status,
      toStatus: OrderStatus.REVISION_REQUESTED,
      note: dto.reason,
    });

    await this.notifications.notify(order.providerId, {
      title: 'Revizyon Talebi Geldi',
      body: `${order.orderNumber}: ${dto.reason}`,
      linkUrl: '/freelancer',
    });

    return updated;
  }

  async approveAndComplete(orderId: string, customerId: string) {
    const [order] = await this.dbService.db
      .select()
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);
    if (!order) throw new NotFoundException('Siparis bulunamadi.');
    if (order.customerId !== customerId) {
      throw new ForbiddenException('Sadece musteri siparisi onaylayabilir.');
    }
    if (order.status !== OrderStatus.DELIVERED && order.status !== OrderStatus.IN_REVIEW) {
      throw new BadRequestException('Siparis onay asamasinda degil.');
    }

    await this.financeService.releaseOrderPayout({
      orderId: order.id,
      providerId: order.providerId,
      grossAmount: Number(order.grossAmount),
      netProviderAmount: Number(order.netProviderAmount),
      commissionAmount: Number(order.commissionAmount),
      currency: order.currency,
    });

    const [updated] = await this.dbService.db
      .update(orders)
      .set({ status: OrderStatus.COMPLETED, completedAt: new Date(), updatedAt: new Date() })
      .where(eq(orders.id, order.id))
      .returning();

    await this.dbService.db
      .update(profiles)
      .set({ completedJobsCount: sql`${profiles.completedJobsCount} + 1` })
      .where(eq(profiles.userId, order.providerId));

    // Otomatik Freelancer Başarı Seviyesi Güncelleme Motoru
    const [provProfile] = await this.dbService.db
      .select({
        completedJobsCount: profiles.completedJobsCount,
        averageRating: profiles.averageRating,
      })
      .from(profiles)
      .where(eq(profiles.userId, order.providerId))
      .limit(1);

    if (provProfile) {
      const jobs = provProfile.completedJobsCount;
      const rating = Number(provProfile.averageRating || 0);
      let newLevel: 'NEW_MEMBER' | 'EXPERIENCED' | 'PROFESSIONAL' | 'EXPERT_PLUS' | 'ELITE' = 'NEW_MEMBER';
      if (jobs >= 30 && rating >= 4.8) newLevel = 'ELITE';
      else if (jobs >= 15 && rating >= 4.5) newLevel = 'EXPERT_PLUS';
      else if (jobs >= 5) newLevel = 'PROFESSIONAL';
      else if (jobs >= 1) newLevel = 'EXPERIENCED';

      await this.dbService.db
        .update(profiles)
        .set({ freelancerLevel: newLevel })
        .where(eq(profiles.userId, order.providerId));
    }

    await this.dbService.db.insert(orderEvents).values({
      orderId: order.id,
      actorId: customerId,
      fromStatus: order.status,
      toStatus: OrderStatus.COMPLETED,
      note: 'Siparis onaylandi ve hakedis olusturuldu',
    });

    await this.notifications.notify(order.providerId, {
      title: 'Sipariş Onaylandı • Hakedişiniz Cüzdanda!',
      body: `${order.orderNumber} tamamlandı. ₺${order.netProviderAmount} kullanılabilir bakiyenize aktarıldı.`,
      linkUrl: '/freelancer',
    });

    return updated;
  }

  async myOrders(userId: string) {
    const rows = await this.dbService.db
      .select()
      .from(orders)
      .where(or(eq(orders.customerId, userId), eq(orders.providerId, userId)))
      .orderBy(desc(orders.createdAt));

    if (rows.length === 0) return [];

    const orderIds = rows.map((r) => r.id);
    const allDeliveries = await this.dbService.db
      .select()
      .from(deliveries)
      .where(inArray(deliveries.orderId, orderIds))
      .orderBy(desc(deliveries.createdAt));

    const delivMap = new Map<string, typeof allDeliveries>();
    for (const d of allDeliveries) {
      const list = delivMap.get(d.orderId) || [];
      list.push(d);
      delivMap.set(d.orderId, list);
    }

    return rows.map((r) => ({
      ...r,
      deliveries: delivMap.get(r.id) || [],
    }));
  }

  async getOrderDetail(orderId: string, userId: string) {
    const [order] = await this.dbService.db
      .select()
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);
    if (!order) throw new NotFoundException('Siparis bulunamadi.');
    if (order.customerId !== userId && order.providerId !== userId) {
      throw new ForbiddenException('Bu siparisi goruntuleme yetkiniz yok.');
    }

    const events = await this.dbService.db
      .select()
      .from(orderEvents)
      .where(eq(orderEvents.orderId, order.id))
      .orderBy(desc(orderEvents.createdAt));
    const orderDeliveries = await this.dbService.db
      .select()
      .from(deliveries)
      .where(eq(deliveries.orderId, order.id));

    return { ...order, events, deliveries: orderDeliveries };
  }

  async cancelPendingOrder(orderId: string, customerId: string) {
    const [order] = await this.dbService.db
      .select()
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);
    if (!order) throw new NotFoundException('Siparis bulunamadi.');
    if (order.customerId !== customerId) {
      throw new ForbiddenException('Sadece siparis sahibi iptal edebilir.');
    }
    if (order.status !== OrderStatus.CREATED) {
      throw new BadRequestException('Sadece odeme bekleyen siparisler iptal edilebilir.');
    }

    const [updated] = await this.dbService.db
      .update(orders)
      .set({ status: OrderStatus.CANCELLED, updatedAt: new Date() })
      .where(eq(orders.id, order.id))
      .returning();

    await this.dbService.db.insert(orderEvents).values({
      orderId: order.id,
      actorId: customerId,
      fromStatus: order.status,
      toStatus: OrderStatus.CANCELLED,
      note: 'Odeme oncesi musteri tarafindan iptal edildi',
    });

    return updated;
  }
}

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @UseGuards(JwtAuthGuard)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateOrderDto) {
    return this.ordersService.createOrder(user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  myOrders(@CurrentUser() user: AuthUser) {
    return this.ordersService.myOrders(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id')
  detail(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.ordersService.getOrderDetail(id, user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/pay')
  pay(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.ordersService.payAndVerifyOrder(id, user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/cancel')
  cancel(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.ordersService.cancelPendingOrder(id, user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/deliver')
  deliver(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: DeliverOrderDto,
  ) {
    return this.ordersService.deliverOrder(id, user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/revision')
  revision(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: RequestRevisionDto,
  ) {
    return this.ordersService.requestRevision(id, user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/approve')
  approve(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.ordersService.approveAndComplete(id, user.id);
  }
}

@Module({
  imports: [FinanceModule],
  controllers: [SandboxCheckoutController, OrdersController],
  providers: [OrdersService, SandboxCheckoutService],
  exports: [OrdersService],
})
export class OrdersModule {}
