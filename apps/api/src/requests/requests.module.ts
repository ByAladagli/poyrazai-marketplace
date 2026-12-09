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
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { and, desc, eq, ne } from 'drizzle-orm';
import { IsArray, IsInt, IsObject, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { UserRole } from '@marketplace/shared';
import { DatabaseService } from '../database/database.service';
import {
  categories,
  profiles,
  requestMatches,
  serviceRequests,
  userRoles,
  users,
} from '../database/schema';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { NotificationsService } from '../notifications/notifications.module';

export class CreateServiceRequestDto {
  @IsUUID()
  categoryId!: string;

  @IsString()
  title!: string;

  @IsString()
  description!: string;

  @IsString()
  city!: string;

  @IsOptional()
  @IsString()
  district?: string;

  @IsOptional()
  @IsObject()
  answers?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  mediaUrls?: string[];
}

export class QuoteRequestMatchDto {
  @IsString()
  quotedPrice!: string;

  @IsInt()
  @Min(1)
  estimatedDays!: number;

  @IsString()
  message!: string;
}

@Injectable()
export class RequestsService {
  constructor(
    private readonly dbService: DatabaseService,
    private readonly notifications: NotificationsService,
  ) {}

  async createAndMatch(customerId: string, dto: CreateServiceRequestDto) {
    const [cat] = await this.dbService.db
      .select()
      .from(categories)
      .where(eq(categories.id, dto.categoryId))
      .limit(1);
    if (!cat) throw new NotFoundException('Kategori bulunamadi.');

    const [created] = await this.dbService.db
      .insert(serviceRequests)
      .values({
        customerId,
        categoryId: dto.categoryId,
        title: dto.title.trim(),
        description: dto.description,
        city: dto.city.trim(),
        district: dto.district?.trim() || null,
        answers: dto.answers || {},
        mediaUrls: dto.mediaUrls || [],
        status: 'MATCHING',
      })
      .returning();

    // Armut Tarzı Eşleştirme Algoritması: Bölge + Uzmanlık + Puan + Tamamlanan İş
    const candidates = await this.dbService.db
      .select({
        userId: profiles.userId,
        city: profiles.city,
        district: profiles.district,
        serviceAreas: profiles.serviceAreas,
        averageRating: profiles.averageRating,
        completedJobsCount: profiles.completedJobsCount,
      })
      .from(profiles)
      .innerJoin(userRoles, eq(userRoles.userId, profiles.userId))
      .where(and(eq(userRoles.role, UserRole.FREELANCER), ne(profiles.userId, customerId)));

    const reqCity = dto.city.trim().toLowerCase();
    const reqDistrict = dto.district?.trim().toLowerCase();

    const matchedProviders: { providerId: string; score: number }[] = [];

    for (const c of candidates) {
      const profileCityMatch = c.city?.toLowerCase() === reqCity;
      const areaMatch = (c.serviceAreas || []).some((area) => {
        if (area.city.toLowerCase() !== reqCity) return false;
        if (!reqDistrict || !area.districts || area.districts.length === 0) return true;
        return area.districts.some((d) => d.toLowerCase() === reqDistrict);
      });

      if (!profileCityMatch && !areaMatch) continue;

      let score = 50;
      if (areaMatch) score += 20;
      if (reqDistrict && c.district?.toLowerCase() === reqDistrict) score += 10;
      score += Math.min(15, Math.round(Number(c.averageRating || 0) * 3));
      score += Math.min(5, c.completedJobsCount);

      matchedProviders.push({ providerId: c.userId, score });
    }

    matchedProviders.sort((a, b) => b.score - a.score);
    const topMatches = matchedProviders.slice(0, 20);

    if (topMatches.length > 0) {
      await this.dbService.db.insert(requestMatches).values(
        topMatches.map((m) => ({
          requestId: created.id,
          providerId: m.providerId,
          matchScore: m.score,
        })),
      );
      await this.notifications.notifyMany(
        topMatches.map((m) => m.providerId),
        {
          title: 'Bölgenizde Yeni Hizmet Talebi',
          body: `${created.city} — "${created.title}" için fiyat teklifi verebilirsiniz.`,
          linkUrl: '/freelancer',
        },
      );
    }

    return {
      request: created,
      matchedCount: topMatches.length,
    };
  }

  async myRequests(customerId: string) {
    const reqs = await this.dbService.db
      .select()
      .from(serviceRequests)
      .where(eq(serviceRequests.customerId, customerId))
      .orderBy(desc(serviceRequests.createdAt));

    const results = [];
    for (const r of reqs) {
      const matches = await this.dbService.db
        .select({
          match: requestMatches,
          providerUsername: users.username,
          providerName: profiles.displayName,
          providerRating: profiles.averageRating,
        })
        .from(requestMatches)
        .innerJoin(users, eq(users.id, requestMatches.providerId))
        .innerJoin(profiles, eq(profiles.userId, requestMatches.providerId))
        .where(eq(requestMatches.requestId, r.id));
      results.push({ ...r, matches });
    }
    return results;
  }

  async getMyMatchedRequests(providerId: string) {
    return this.dbService.db
      .select({
        match: requestMatches,
        request: serviceRequests,
      })
      .from(requestMatches)
      .innerJoin(serviceRequests, eq(serviceRequests.id, requestMatches.requestId))
      .where(eq(requestMatches.providerId, providerId))
      .orderBy(desc(requestMatches.createdAt));
  }

  async sendQuote(requestId: string, providerId: string, dto: QuoteRequestMatchDto) {
    const [match] = await this.dbService.db
      .select()
      .from(requestMatches)
      .where(and(eq(requestMatches.requestId, requestId), eq(requestMatches.providerId, providerId)))
      .limit(1);

    if (!match) {
      throw new ForbiddenException('Bu hizmet talebi ile eslesmediniz.');
    }

    const [reqCheck] = await this.dbService.db
      .select({ customerId: serviceRequests.customerId, status: serviceRequests.status })
      .from(serviceRequests)
      .where(eq(serviceRequests.id, requestId))
      .limit(1);
    if (!reqCheck || reqCheck.status === 'ASSIGNED' || reqCheck.status === 'CANCELLED') {
      throw new BadRequestException('Bu hizmet talebi artik teklife kapali.');
    }
    if (reqCheck.customerId === providerId) {
      throw new BadRequestException('Kendi talebinize fiyat teklifi veremezsiniz.');
    }

    const [updated] = await this.dbService.db
      .update(requestMatches)
      .set({
        quotedPrice: dto.quotedPrice,
        estimatedDays: dto.estimatedDays,
        message: dto.message,
        respondedAt: new Date(),
      })
      .where(eq(requestMatches.id, match.id))
      .returning();

    await this.dbService.db
      .update(serviceRequests)
      .set({ status: 'PROPOSALS_RECEIVED', updatedAt: new Date() })
      .where(eq(serviceRequests.id, requestId));

    const [reqRow] = await this.dbService.db
      .select({ customerId: serviceRequests.customerId, title: serviceRequests.title })
      .from(serviceRequests)
      .where(eq(serviceRequests.id, requestId))
      .limit(1);
    if (reqRow) {
      await this.notifications.notify(reqRow.customerId, {
        title: 'Talebinize Fiyat Teklifi Geldi',
        body: `"${reqRow.title}" için ₺${dto.quotedPrice} teklif gönderildi.`,
        linkUrl: '/musteri',
      });
    }

    return updated;
  }

  async selectMatch(requestId: string, matchId: string, customerId: string) {
    const [reqRow] = await this.dbService.db
      .select()
      .from(serviceRequests)
      .where(eq(serviceRequests.id, requestId))
      .limit(1);
    if (!reqRow) throw new NotFoundException('Talep bulunamadi.');
    if (reqRow.customerId !== customerId) {
      throw new ForbiddenException('Sadece talep sahibi uzman secebilir.');
    }

    const [match] = await this.dbService.db
      .select()
      .from(requestMatches)
      .where(and(eq(requestMatches.id, matchId), eq(requestMatches.requestId, requestId)))
      .limit(1);
    if (!match || !match.quotedPrice) {
      throw new BadRequestException('Secilen eslesme henuz fiyat teklifi gondermemis.');
    }

    await this.dbService.db
      .update(requestMatches)
      .set({ status: 'REJECTED' })
      .where(eq(requestMatches.requestId, requestId));

    const [accepted] = await this.dbService.db
      .update(requestMatches)
      .set({ status: 'ACCEPTED' })
      .where(eq(requestMatches.id, matchId))
      .returning();

    await this.dbService.db
      .update(serviceRequests)
      .set({ status: 'ASSIGNED', acceptedMatchId: matchId, updatedAt: new Date() })
      .where(eq(serviceRequests.id, requestId));

    return { requestId, acceptedMatch: accepted };
  }

  async closeRequest(requestId: string, customerId: string) {
    const [reqRow] = await this.dbService.db
      .select()
      .from(serviceRequests)
      .where(eq(serviceRequests.id, requestId))
      .limit(1);
    if (!reqRow) throw new NotFoundException('Talep bulunamadi.');
    if (reqRow.customerId !== customerId) {
      throw new ForbiddenException('Sadece talep sahibi kapatabilir.');
    }
    if (reqRow.status === 'ASSIGNED' || reqRow.status === 'CANCELLED') {
      throw new BadRequestException('Bu talep kapatilamaz.');
    }
    const [updated] = await this.dbService.db
      .update(serviceRequests)
      .set({ status: 'CANCELLED', updatedAt: new Date() })
      .where(eq(serviceRequests.id, requestId))
      .returning();
    return updated;
  }
}

@Controller('requests')
export class RequestsController {
  constructor(private readonly requestsService: RequestsService) {}

  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.CUSTOMER, UserRole.COMPANY)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateServiceRequestDto) {
    return this.requestsService.createAndMatch(user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  myRequests(@CurrentUser() user: AuthUser) {
    return this.requestsService.myRequests(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.FREELANCER, UserRole.COMPANY)
  @Get('matches/me')
  myMatches(@CurrentUser() user: AuthUser) {
    return this.requestsService.getMyMatchedRequests(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.FREELANCER, UserRole.COMPANY)
  @Post(':id/quote')
  quote(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: QuoteRequestMatchDto) {
    return this.requestsService.sendQuote(id, user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/matches/:matchId/select')
  selectMatch(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('matchId') matchId: string,
  ) {
    return this.requestsService.selectMatch(id, matchId, user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id/close')
  close(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.requestsService.closeRequest(id, user.id);
  }
}

@Module({
  controllers: [RequestsController],
  providers: [RequestsService],
  exports: [RequestsService],
})
export class RequestsModule {}
