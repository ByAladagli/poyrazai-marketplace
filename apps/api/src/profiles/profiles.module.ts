import {
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { and, desc, eq, ilike, inArray } from 'drizzle-orm';
import { IsArray, IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { WorkMode } from '@marketplace/shared';
import { DatabaseService } from '../database/database.service';
import { plans, profiles, reviews, servicePackages, services, subscriptions, users } from '../database/schema';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  displayName?: string;

  @IsOptional()
  @IsString()
  headline?: string;

  @IsOptional()
  @IsString()
  bio?: string;

  @IsOptional()
  @IsString()
  avatarUrl?: string;

  @IsOptional()
  @IsString()
  coverUrl?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  district?: string;

  @IsOptional()
  @IsString()
  whatsappNumber?: string;

  @IsOptional()
  @IsEnum(WorkMode)
  workMode?: WorkMode;

  @IsOptional()
  @IsInt()
  @Min(0)
  experienceYears?: number;

  @IsOptional()
  @IsArray()
  skills?: string[];

  @IsOptional()
  @IsArray()
  languages?: string[];

  @IsOptional()
  @IsArray()
  certifications?: { title: string; issuer: string; year?: number }[];

  @IsOptional()
  @IsArray()
  serviceAreas?: { city: string; districts?: string[] }[];
}

function buildWhatsappUrl(raw?: string | null): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 11) {
    digits = `90${digits.slice(1)}`;
  } else if (digits.length === 10 && digits.startsWith('5')) {
    digits = `90${digits}`;
  }
  return digits.length >= 10 ? `https://wa.me/${digits}` : null;
}

@Injectable()
export class ProfilesService {
  constructor(private readonly dbService: DatabaseService) {}

  async isUserPremium(userId: string): Promise<boolean> {
    const [sub] = await this.dbService.db
      .select({ code: plans.code, status: subscriptions.status })
      .from(subscriptions)
      .innerJoin(plans, eq(plans.id, subscriptions.planId))
      .where(eq(subscriptions.userId, userId))
      .orderBy(desc(subscriptions.createdAt))
      .limit(1);
    return Boolean(sub && sub.status === 'ACTIVE' && (sub.code === 'PRO' || sub.code === 'AGENCY'));
  }

  async getByUsername(username: string) {
    const [row] = await this.dbService.db
      .select({
        profile: profiles,
        user: {
          id: users.id,
          username: users.username,
          isIdentityVerified: users.isIdentityVerified,
          isEmailVerified: users.isEmailVerified,
          lastActiveAt: users.lastActiveAt,
          createdAt: users.createdAt,
        },
      })
      .from(users)
      .innerJoin(profiles, eq(profiles.userId, users.id))
      .where(eq(users.username, username.toLowerCase()))
      .limit(1);

    if (!row) throw new NotFoundException('Profil bulunamadi.');
    const isPremium = await this.isUserPremium(row.user.id);
    const whatsappUrl = isPremium ? buildWhatsappUrl(row.profile.whatsappNumber) : null;
    const { whatsappNumber: _hidden, ...safeProfile } = row.profile;

    const activeServices = await this.dbService.db
      .select()
      .from(services)
      .where(and(eq(services.providerId, row.user.id), eq(services.status, 'ACTIVE')))
      .orderBy(desc(services.orderCount), desc(services.createdAt))
      .limit(12);

    let providerServices: Array<(typeof activeServices)[number] & { minPrice: number }> = [];
    if (activeServices.length > 0) {
      const sIds = activeServices.map((s) => s.id);
      const pkgs = await this.dbService.db
        .select()
        .from(servicePackages)
        .where(inArray(servicePackages.serviceId, sIds));
      providerServices = activeServices.map((s) => {
        const sPkgs = pkgs.filter((p) => p.serviceId === s.id);
        const minPrice =
          sPkgs.length > 0 ? Math.min(...sPkgs.map((p) => Number(p.price))) : 0;
        return { ...s, minPrice };
      });
    }

    const providerReviews = await this.dbService.db
      .select({
        id: reviews.id,
        overallRating: reviews.overallRating,
        comment: reviews.comment,
        response: reviews.response,
        createdAt: reviews.createdAt,
        reviewerName: profiles.displayName,
      })
      .from(reviews)
      .innerJoin(profiles, eq(profiles.userId, reviews.reviewerId))
      .where(eq(reviews.revieweeId, row.user.id))
      .orderBy(desc(reviews.createdAt))
      .limit(10);

    return {
      ...safeProfile,
      isPremium,
      whatsappUrl,
      user: row.user,
      services: providerServices,
      reviews: providerReviews,
    };
  }

  async updateMyProfile(userId: string, dto: UpdateProfileDto) {
    const [updated] = await this.dbService.db
      .update(profiles)
      .set({
        ...dto,
        updatedAt: new Date(),
      })
      .where(eq(profiles.userId, userId))
      .returning();

    if (!updated) throw new NotFoundException('Profil bulunamadi.');
    return updated;
  }

  async searchProviders(filters: { city?: string; workMode?: WorkMode; skill?: string; limit?: number }) {
    const conditions = [];
    if (filters.city) {
      conditions.push(ilike(profiles.city, `%${filters.city}%`));
    }
    if (filters.workMode) {
      conditions.push(eq(profiles.workMode, filters.workMode));
    }

    const rows = await this.dbService.db
      .select({
        id: profiles.id,
        userId: profiles.userId,
        displayName: profiles.displayName,
        headline: profiles.headline,
        city: profiles.city,
        workMode: profiles.workMode,
        freelancerLevel: profiles.freelancerLevel,
        averageRating: profiles.averageRating,
        completedJobsCount: profiles.completedJobsCount,
        skills: profiles.skills,
        whatsappNumber: profiles.whatsappNumber,
        username: users.username,
        isIdentityVerified: users.isIdentityVerified,
      })
      .from(profiles)
      .innerJoin(users, eq(users.id, profiles.userId))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(profiles.averageRating), desc(profiles.completedJobsCount))
      .limit(Math.min(50, filters.limit || 20));

    const filtered = filters.skill
      ? rows.filter((r) => (r.skills || []).some((s) => s.toLowerCase().includes(filters.skill!.toLowerCase())))
      : rows;

    const enriched = [];
    for (const r of filtered) {
      const isPremium = await this.isUserPremium(r.userId);
      const whatsappUrl = isPremium ? buildWhatsappUrl(r.whatsappNumber) : null;
      const { whatsappNumber: _hidden, ...safeRow } = r;
      enriched.push({ ...safeRow, isPremium, whatsappUrl });
    }
    return enriched;
  }
}

@Controller('profiles')
export class ProfilesController {
  constructor(private readonly profilesService: ProfilesService) {}

  @Get()
  search(
    @Query('city') city?: string,
    @Query('workMode') workMode?: WorkMode,
    @Query('skill') skill?: string,
  ) {
    return this.profilesService.searchProviders({ city, workMode, skill });
  }

  @UseGuards(JwtAuthGuard)
  @Patch('me')
  updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    return this.profilesService.updateMyProfile(user.id, dto);
  }

  @Get(':username')
  getByUsername(@Param('username') username: string) {
    return this.profilesService.getByUsername(username);
  }
}

@Module({
  controllers: [ProfilesController],
  providers: [ProfilesService],
  exports: [ProfilesService],
})
export class ProfilesModule {}
