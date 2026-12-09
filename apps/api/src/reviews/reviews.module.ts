import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { and, desc, eq, sql } from 'drizzle-orm';
import { IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { OrderStatus } from '@marketplace/shared';
import { DatabaseService } from '../database/database.service';
import { orders, profiles, reviews } from '../database/schema';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { NotificationsService } from '../notifications/notifications.module';

export class CreateReviewDto {
  @IsUUID()
  orderId!: string;

  @IsInt()
  @Min(1)
  @Max(5)
  overallRating!: number;

  @IsInt()
  @Min(1)
  @Max(5)
  qualityRating!: number;

  @IsInt()
  @Min(1)
  @Max(5)
  communicationRating!: number;

  @IsInt()
  @Min(1)
  @Max(5)
  timelinessRating!: number;

  @IsOptional()
  @IsString()
  comment?: string;
}

@Injectable()
export class ReviewsService {
  constructor(
    private readonly dbService: DatabaseService,
    private readonly notifications: NotificationsService,
  ) {}

  async createReview(reviewerId: string, dto: CreateReviewDto) {
    const [order] = await this.dbService.db
      .select()
      .from(orders)
      .where(eq(orders.id, dto.orderId))
      .limit(1);
    if (!order) throw new NotFoundException('Siparis bulunamadi.');
    if (order.status !== OrderStatus.COMPLETED) {
      throw new BadRequestException('Sadece tamamlanmis siparisler degerlendirilebilir.');
    }

    let revieweeId: string;
    if (order.customerId === reviewerId) {
      revieweeId = order.providerId;
    } else if (order.providerId === reviewerId) {
      revieweeId = order.customerId;
    } else {
      throw new ForbiddenException('Bu siparisi degerlendirme yetkiniz yok.');
    }

    const existing = await this.dbService.db
      .select({ id: reviews.id })
      .from(reviews)
      .where(and(eq(reviews.orderId, order.id), eq(reviews.reviewerId, reviewerId)))
      .limit(1);
    if (existing.length > 0) {
      throw new ConflictException('Bu siparis icin zaten degerlendirme yaptiniz.');
    }

    const [created] = await this.dbService.db
      .insert(reviews)
      .values({
        orderId: order.id,
        reviewerId,
        revieweeId,
        overallRating: dto.overallRating,
        qualityRating: dto.qualityRating,
        communicationRating: dto.communicationRating,
        timelinessRating: dto.timelinessRating,
        comment: dto.comment || null,
      })
      .returning();

    const [agg] = await this.dbService.db
      .select({
        avg: sql<string>`ROUND(AVG(${reviews.overallRating}), 2)`,
        cnt: sql<number>`COUNT(*)::int`,
      })
      .from(reviews)
      .where(eq(reviews.revieweeId, revieweeId));

    await this.dbService.db
      .update(profiles)
      .set({
        averageRating: agg?.avg || '0.00',
        reviewCount: agg?.cnt || 0,
      })
      .where(eq(profiles.userId, revieweeId));

    await this.notifications.notify(revieweeId, {
      title: `Yeni Değerlendirme (${dto.overallRating} ★)`,
      body: dto.comment ? dto.comment.slice(0, 90) : 'Tamamlanan siparişiniz için puan verildi.',
      linkUrl: '/freelancer',
    });

    return created;
  }

  async listForUser(userId: string) {
    return this.dbService.db
      .select()
      .from(reviews)
      .where(eq(reviews.revieweeId, userId))
      .orderBy(desc(reviews.createdAt));
  }

  async respondToReview(reviewId: string, revieweeId: string, response: string) {
    const clean = response?.trim();
    if (!clean) throw new BadRequestException('Yanit metni bos olamaz.');

    const [rev] = await this.dbService.db
      .select()
      .from(reviews)
      .where(eq(reviews.id, reviewId))
      .limit(1);
    if (!rev) throw new NotFoundException('Degerlendirme bulunamadi.');
    if (rev.revieweeId !== revieweeId) {
      throw new ForbiddenException('Sadece size yapilan degerlendirmelere yanit verebilirsiniz.');
    }

    const [updated] = await this.dbService.db
      .update(reviews)
      .set({ response: clean })
      .where(eq(reviews.id, reviewId))
      .returning();
    return updated;
  }
}

@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @UseGuards(JwtAuthGuard)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateReviewDto) {
    return this.reviewsService.createReview(user.id, dto);
  }

  @Get('user/:userId')
  listForUser(@Param('userId') userId: string) {
    return this.reviewsService.listForUser(userId);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id/respond')
  respond(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body('response') response: string,
  ) {
    return this.reviewsService.respondToReview(id, user.id, response);
  }
}

@Module({
  controllers: [ReviewsController],
  providers: [ReviewsService],
  exports: [ReviewsService],
})
export class ReviewsModule {}
