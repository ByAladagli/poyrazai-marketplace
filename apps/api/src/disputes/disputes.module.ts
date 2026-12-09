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
import { desc, eq } from 'drizzle-orm';
import { IsArray, IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';
import { OrderStatus, UserRole } from '@marketplace/shared';
import { DatabaseService } from '../database/database.service';
import { auditLogs, disputes, orderEvents, orders } from '../database/schema';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { FinanceModule, FinanceService } from '../finance/finance.module';

export class OpenDisputeDto {
  @IsUUID()
  orderId!: string;

  @IsString()
  reason!: string;

  @IsOptional()
  @IsArray()
  evidenceUrls?: string[];
}

export class ResolveDisputeDto {
  @IsEnum(['RESOLVED_REFUND', 'RESOLVED_RELEASE'])
  decision!: 'RESOLVED_REFUND' | 'RESOLVED_RELEASE';

  @IsString()
  resolutionNote!: string;
}

@Injectable()
export class DisputesService {
  constructor(
    private readonly dbService: DatabaseService,
    private readonly financeService: FinanceService,
  ) {}

  async open(userId: string, dto: OpenDisputeDto) {
    const [order] = await this.dbService.db
      .select()
      .from(orders)
      .where(eq(orders.id, dto.orderId))
      .limit(1);
    if (!order) throw new NotFoundException('Siparis bulunamadi.');
    if (order.customerId !== userId && order.providerId !== userId) {
      throw new ForbiddenException('Bu siparis icin uyusmazlik acma yetkiniz yok.');
    }
    if (
      order.status === OrderStatus.CREATED ||
      order.status === OrderStatus.DISPUTED ||
      order.status === OrderStatus.COMPLETED ||
      order.status === OrderStatus.REFUNDED ||
      order.status === OrderStatus.CANCELLED
    ) {
      throw new BadRequestException('Sadece odemesi yapilmis aktif siparislerde uyusmazlik acilabilir.');
    }

    const [created] = await this.dbService.db
      .insert(disputes)
      .values({
        orderId: order.id,
        openedById: userId,
        reason: dto.reason,
        evidenceUrls: dto.evidenceUrls || [],
        status: 'OPEN',
      })
      .returning();

    await this.dbService.db
      .update(orders)
      .set({ status: OrderStatus.DISPUTED, updatedAt: new Date() })
      .where(eq(orders.id, order.id));

    await this.dbService.db.insert(orderEvents).values({
      orderId: order.id,
      actorId: userId,
      fromStatus: order.status,
      toStatus: OrderStatus.DISPUTED,
      note: `Uyusmazlik acildi: ${dto.reason}`,
    });

    return created;
  }

  async listAll() {
    return this.dbService.db.select().from(disputes).orderBy(desc(disputes.createdAt));
  }

  async resolve(adminId: string, disputeId: string, dto: ResolveDisputeDto) {
    const [dispute] = await this.dbService.db
      .select()
      .from(disputes)
      .where(eq(disputes.id, disputeId))
      .limit(1);
    if (!dispute) throw new NotFoundException('Uyusmazlik bulunamadi.');
    if (dispute.status === 'RESOLVED_REFUND' || dispute.status === 'RESOLVED_RELEASE') {
      throw new BadRequestException('Bu uyusmazlik zaten cozulmus.');
    }

    const [order] = await this.dbService.db
      .select()
      .from(orders)
      .where(eq(orders.id, dispute.orderId))
      .limit(1);
    if (!order) throw new NotFoundException('Siparis bulunamadi.');

    if (dto.decision === 'RESOLVED_REFUND') {
      await this.financeService.refundOrderEscrow({
        orderId: order.id,
        providerId: order.providerId,
        grossAmount: Number(order.grossAmount),
        netProviderAmount: Number(order.netProviderAmount),
        currency: order.currency,
      });
      await this.dbService.db
        .update(orders)
        .set({ status: OrderStatus.REFUNDED, updatedAt: new Date() })
        .where(eq(orders.id, order.id));
    } else {
      await this.financeService.releaseOrderPayout({
        orderId: order.id,
        providerId: order.providerId,
        grossAmount: Number(order.grossAmount),
        netProviderAmount: Number(order.netProviderAmount),
        commissionAmount: Number(order.commissionAmount),
        currency: order.currency,
      });
      await this.dbService.db
        .update(orders)
        .set({ status: OrderStatus.COMPLETED, completedAt: new Date(), updatedAt: new Date() })
        .where(eq(orders.id, order.id));
    }

    const [resolved] = await this.dbService.db
      .update(disputes)
      .set({
        status: dto.decision,
        resolutionNote: dto.resolutionNote,
        resolvedById: adminId,
        resolvedAt: new Date(),
      })
      .where(eq(disputes.id, disputeId))
      .returning();

    await this.dbService.db.insert(auditLogs).values({
      actorId: adminId,
      action: `DISPUTE_${dto.decision}`,
      targetType: 'DISPUTE',
      targetId: disputeId,
      details: { orderId: order.id, note: dto.resolutionNote },
    });

    return resolved;
  }
}

@Controller('disputes')
export class DisputesController {
  constructor(private readonly disputesService: DisputesService) {}

  @UseGuards(JwtAuthGuard)
  @Post()
  open(@CurrentUser() user: AuthUser, @Body() dto: OpenDisputeDto) {
    return this.disputesService.open(user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.MODERATOR, UserRole.FINANCE_MANAGER)
  @Get()
  listAll() {
    return this.disputesService.listAll();
  }

  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.MODERATOR, UserRole.FINANCE_MANAGER)
  @Post(':id/resolve')
  resolve(
    @CurrentUser() admin: AuthUser,
    @Param('id') id: string,
    @Body() dto: ResolveDisputeDto,
  ) {
    return this.disputesService.resolve(admin.id, id, dto);
  }
}

@Module({
  imports: [FinanceModule],
  controllers: [DisputesController],
  providers: [DisputesService],
  exports: [DisputesService],
})
export class DisputesModule {}
