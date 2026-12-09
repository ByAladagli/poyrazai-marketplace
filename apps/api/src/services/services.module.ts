import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { and, desc, eq, ilike, inArray, ne, or, sql } from 'drizzle-orm';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { UserRole, WorkMode } from '@marketplace/shared';
import { DatabaseService } from '../database/database.service';
import { categories, favorites, plans, profiles, servicePackages, services, subscriptions, users } from '../database/schema';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { NotificationsService } from '../notifications/notifications.module';

export class ServicePackageDto {
  @IsEnum(['BASIC', 'STANDARD', 'PREMIUM'])
  tier!: 'BASIC' | 'STANDARD' | 'PREMIUM';

  @IsString()
  title!: string;

  @IsString()
  description!: string;

  @IsString()
  price!: string;

  @IsInt()
  @Min(1)
  deliveryDays!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  revisionLimit?: number;

  @IsOptional()
  @IsArray()
  features?: string[];
}

export class CreateServiceDto {
  @IsUUID()
  categoryId!: string;

  @IsString()
  title!: string;

  @IsString()
  description!: string;

  @IsOptional()
  @IsString()
  scope?: string;

  @IsOptional()
  @IsString()
  deliverables?: string;

  @IsOptional()
  @IsEnum(WorkMode)
  workMode?: WorkMode;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  coverImageUrl?: string;

  @IsOptional()
  @IsArray()
  galleryUrls?: string[];

  @IsOptional()
  @IsArray()
  requirementsQuestions?: { key: string; question: string; required: boolean }[];

  @IsOptional()
  @IsArray()
  extras?: { key: string; title: string; price: string }[];

  @IsOptional()
  @IsObject()
  attributeValues?: Record<string, unknown>;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServicePackageDto)
  packages!: ServicePackageDto[];
}

export class UpdateServiceDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  coverImageUrl?: string;

  @IsOptional()
  @IsArray()
  extras?: { key: string; title: string; price: string }[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServicePackageDto)
  packages?: ServicePackageDto[];
}

export class ModerateServiceDto {
  @IsEnum(['ACTIVE', 'REJECTED', 'PAUSED'])
  status!: 'ACTIVE' | 'REJECTED' | 'PAUSED';
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

@Injectable()
export class ServicesService {
  constructor(
    private readonly dbService: DatabaseService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(providerId: string, dto: CreateServiceDto) {
    if (!dto.packages || dto.packages.length === 0) {
      throw new BadRequestException('En az bir hizmet paketi eklenmelidir.');
    }

    const [cat] = await this.dbService.db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.id, dto.categoryId))
      .limit(1);
    if (!cat) throw new NotFoundException('Kategori bulunamadi.');

    // Abonelik Hizmet Ilani Kotasi Kontrolu
    const [sub] = await this.dbService.db
      .select({ maxServices: plans.maxServices, status: subscriptions.status })
      .from(subscriptions)
      .innerJoin(plans, eq(plans.id, subscriptions.planId))
      .where(eq(subscriptions.userId, providerId))
      .orderBy(desc(subscriptions.createdAt))
      .limit(1);
    const maxAllowed = sub && sub.status === 'ACTIVE' ? sub.maxServices : 3;
    const [cntRow] = await this.dbService.db
      .select({ count: sql<number>`COUNT(*)::int` })
      .from(services)
      .where(eq(services.providerId, providerId));
    if ((cntRow?.count || 0) >= maxAllowed) {
      throw new BadRequestException(
        `Mevcut planinizda en fazla ${maxAllowed} hizmet ilani acabilirsiniz. Daha fazla ilan icin PRO veya AJANS paketine gecin.`,
      );
    }

    const slug = `${slugify(dto.title)}-${Date.now().toString(36)}`;

    const [created] = await this.dbService.db
      .insert(services)
      .values({
        providerId,
        categoryId: dto.categoryId,
        title: dto.title.trim(),
        slug,
        description: dto.description,
        scope: dto.scope || null,
        deliverables: dto.deliverables || null,
        workMode: dto.workMode || WorkMode.REMOTE,
        city: dto.city || null,
        coverImageUrl: dto.coverImageUrl || null,
        galleryUrls: dto.galleryUrls || [],
        requirementsQuestions: dto.requirementsQuestions || [],
        extras: dto.extras || [],
        attributeValues: dto.attributeValues || {},
        status: 'PENDING_REVIEW',
      })
      .returning();

    const insertedPackages = await this.dbService.db
      .insert(servicePackages)
      .values(
        dto.packages.map((p) => ({
          serviceId: created.id,
          tier: p.tier,
          title: p.title,
          description: p.description,
          price: p.price,
          deliveryDays: p.deliveryDays,
          revisionLimit: p.revisionLimit ?? 1,
          features: p.features || [],
        })),
      )
      .returning();

    return { ...created, packages: insertedPackages };
  }

  async list(filters: {
    categoryId?: string;
    categorySlug?: string;
    q?: string;
    workMode?: WorkMode;
    city?: string;
    status?: string;
    minPrice?: number;
    maxPrice?: number;
    maxDays?: number;
    minRating?: number;
    sort?: string;
    limit?: number;
  }) {
    const conditions = [eq(services.status, (filters.status as 'ACTIVE') || 'ACTIVE')];

    let targetCategoryIds: string[] | null = null;
    if (filters.categoryId || filters.categorySlug) {
      const allCats = await this.dbService.db
        .select({ id: categories.id, parentId: categories.parentId, slug: categories.slug })
        .from(categories);

      const rootCat = filters.categoryId
        ? allCats.find((c) => c.id === filters.categoryId)
        : allCats.find((c) => c.slug === filters.categorySlug);

      if (rootCat) {
        const collected = new Set<string>([rootCat.id]);
        let added = true;
        while (added) {
          added = false;
          for (const c of allCats) {
            if (c.parentId && collected.has(c.parentId) && !collected.has(c.id)) {
              collected.add(c.id);
              added = true;
            }
          }
        }
        targetCategoryIds = Array.from(collected);
      } else if (filters.categorySlug) {
        return [];
      }
    }

    if (targetCategoryIds && targetCategoryIds.length > 0) {
      conditions.push(inArray(services.categoryId, targetCategoryIds));
    }
    if (filters.workMode) conditions.push(eq(services.workMode, filters.workMode));
    if (filters.city) conditions.push(ilike(services.city, `%${filters.city}%`));
    if (filters.q) {
      conditions.push(
        or(ilike(services.title, `%${filters.q}%`), ilike(services.description, `%${filters.q}%`))!,
      );
    }

    const rows = await this.dbService.db
      .select({
        service: services,
        providerUsername: users.username,
        providerName: profiles.displayName,
        providerRating: profiles.averageRating,
        categoryName: categories.name,
        categorySlug: categories.slug,
      })
      .from(services)
      .innerJoin(users, eq(users.id, services.providerId))
      .innerJoin(profiles, eq(profiles.userId, services.providerId))
      .innerJoin(categories, eq(categories.id, services.categoryId))
      .where(and(...conditions))
      .orderBy(desc(services.isSponsored), desc(services.orderCount), desc(services.createdAt))
      .limit(Math.min(100, filters.limit || 50));

    let results = [];
    for (const row of rows) {
      const pkgs = await this.dbService.db
        .select()
        .from(servicePackages)
        .where(eq(servicePackages.serviceId, row.service.id));

      const prices = pkgs.map((p) => Number(p.price));
      const minPkgPrice = prices.length > 0 ? Math.min(...prices) : 0;
      const minPkgDays = pkgs.length > 0 ? Math.min(...pkgs.map((p) => p.deliveryDays)) : 999;

      if (filters.minPrice !== undefined && minPkgPrice < filters.minPrice) continue;
      if (filters.maxPrice !== undefined && minPkgPrice > filters.maxPrice) continue;
      if (filters.maxDays !== undefined && minPkgDays > filters.maxDays) continue;
      if (filters.minRating !== undefined && Number(row.service.averageRating) < filters.minRating) continue;

      results.push({
        ...row.service,
        minPrice: minPkgPrice,
        minDeliveryDays: minPkgDays,
        provider: {
          username: row.providerUsername,
          displayName: row.providerName,
          averageRating: row.providerRating,
        },
        category: { name: row.categoryName, slug: row.categorySlug },
        packages: pkgs,
      });
    }

    if (filters.sort === 'price_asc') {
      results = results.sort((a, b) => a.minPrice - b.minPrice);
    } else if (filters.sort === 'price_desc') {
      results = results.sort((a, b) => b.minPrice - a.minPrice);
    } else if (filters.sort === 'rating') {
      results = results.sort((a, b) => Number(b.averageRating) - Number(a.averageRating));
    } else if (filters.sort === 'fastest') {
      results = results.sort((a, b) => a.minDeliveryDays - b.minDeliveryDays);
    }

    return results;
  }

  async getBySlug(slug: string) {
    const [row] = await this.dbService.db
      .select({
        service: services,
        providerUsername: users.username,
        providerName: profiles.displayName,
        providerRating: profiles.averageRating,
        providerLevel: profiles.freelancerLevel,
        providerWhatsapp: profiles.whatsappNumber,
        categoryName: categories.name,
        categorySlug: categories.slug,
      })
      .from(services)
      .innerJoin(users, eq(users.id, services.providerId))
      .innerJoin(profiles, eq(profiles.userId, services.providerId))
      .innerJoin(categories, eq(categories.id, services.categoryId))
      .where(eq(services.slug, slug))
      .limit(1);

    if (!row) throw new NotFoundException('Hizmet ilani bulunamadi.');

    await this.dbService.db
      .update(services)
      .set({ viewCount: sql`${services.viewCount} + 1` })
      .where(eq(services.id, row.service.id));

    const pkgs = await this.dbService.db
      .select()
      .from(servicePackages)
      .where(eq(servicePackages.serviceId, row.service.id));

    const [sub] = await this.dbService.db
      .select({ code: plans.code, status: subscriptions.status })
      .from(subscriptions)
      .innerJoin(plans, eq(plans.id, subscriptions.planId))
      .where(eq(subscriptions.userId, row.service.providerId))
      .orderBy(desc(subscriptions.createdAt))
      .limit(1);

    const isPremium = Boolean(sub && sub.status === 'ACTIVE' && (sub.code === 'PRO' || sub.code === 'AGENCY'));
    let whatsappUrl: string | null = null;
    if (isPremium && row.providerWhatsapp) {
      let digits = row.providerWhatsapp.replace(/\D/g, '');
      if (digits.startsWith('0') && digits.length === 11) digits = `90${digits.slice(1)}`;
      else if (digits.length === 10 && digits.startsWith('5')) digits = `90${digits}`;
      if (digits.length >= 10) {
        const text = encodeURIComponent(`Merhaba, PoyrazAI üzerindeki "${row.service.title}" hizmetiniz için yazıyorum.`);
        whatsappUrl = `https://wa.me/${digits}?text=${text}`;
      }
    }

    return {
      ...row.service,
      provider: {
        id: row.service.providerId,
        username: row.providerUsername,
        displayName: row.providerName,
        averageRating: row.providerRating,
        level: row.providerLevel,
        isPremium,
        whatsappUrl,
      },
      category: { id: row.service.categoryId, name: row.categoryName, slug: row.categorySlug },
      packages: pkgs,
    };
  }

  async myServices(providerId: string) {
    const rows = await this.dbService.db
      .select()
      .from(services)
      .where(and(eq(services.providerId, providerId), ne(services.status, 'ARCHIVED')))
      .orderBy(desc(services.createdAt));

    const results = [];
    for (const r of rows) {
      const pkgs = await this.dbService.db
        .select()
        .from(servicePackages)
        .where(eq(servicePackages.serviceId, r.id));
      results.push({ ...r, packages: pkgs });
    }
    return results;
  }

  async update(providerId: string, serviceId: string, dto: UpdateServiceDto) {
    const [existing] = await this.dbService.db
      .select()
      .from(services)
      .where(eq(services.id, serviceId))
      .limit(1);
    if (!existing) throw new NotFoundException('Ilan bulunamadi.');
    if (existing.providerId !== providerId) {
      throw new ForbiddenException('Bu ilani duzenleme yetkiniz yok.');
    }

    const [updated] = await this.dbService.db
      .update(services)
      .set({
        ...(dto.title ? { title: dto.title.trim() } : {}),
        ...(dto.description ? { description: dto.description } : {}),
        ...(dto.coverImageUrl !== undefined ? { coverImageUrl: dto.coverImageUrl } : {}),
        ...(dto.extras !== undefined ? { extras: dto.extras } : {}),
        updatedAt: new Date(),
      })
      .where(eq(services.id, serviceId))
      .returning();

    if (dto.packages && dto.packages.length > 0) {
      await this.dbService.db.delete(servicePackages).where(eq(servicePackages.serviceId, serviceId));
      await this.dbService.db.insert(servicePackages).values(
        dto.packages.map((p) => ({
          serviceId,
          tier: p.tier,
          title: p.title,
          description: p.description,
          price: p.price,
          deliveryDays: p.deliveryDays,
          revisionLimit: p.revisionLimit ?? 1,
          features: p.features || [],
        })),
      );
    }

    const pkgs = await this.dbService.db
      .select()
      .from(servicePackages)
      .where(eq(servicePackages.serviceId, serviceId));

    return { ...updated, packages: pkgs };
  }

  async pauseOrResume(providerId: string, serviceId: string, action: 'PAUSED' | 'ACTIVE') {
    const [existing] = await this.dbService.db
      .select()
      .from(services)
      .where(eq(services.id, serviceId))
      .limit(1);
    if (!existing) throw new NotFoundException('Ilan bulunamadi.');
    if (existing.providerId !== providerId) {
      throw new ForbiddenException('Bu ilani duzenleme yetkiniz yok.');
    }
    if (action === 'ACTIVE' && (existing.status === 'PENDING_REVIEW' || existing.status === 'REJECTED')) {
      throw new BadRequestException('Onay bekleyen veya reddedilen ilan dogrudan yayinlanamaz.');
    }

    const [updated] = await this.dbService.db
      .update(services)
      .set({ status: action, updatedAt: new Date() })
      .where(eq(services.id, serviceId))
      .returning();
    return updated;
  }

  async archive(providerId: string, serviceId: string) {
    const [existing] = await this.dbService.db
      .select()
      .from(services)
      .where(eq(services.id, serviceId))
      .limit(1);
    if (!existing) throw new NotFoundException('Ilan bulunamadi.');
    if (existing.providerId !== providerId) {
      throw new ForbiddenException('Bu ilani silme yetkiniz yok.');
    }
    const [updated] = await this.dbService.db
      .update(services)
      .set({ status: 'ARCHIVED', updatedAt: new Date() })
      .where(eq(services.id, serviceId))
      .returning();
    return updated;
  }

  async moderate(serviceId: string, status: 'ACTIVE' | 'REJECTED' | 'PAUSED') {
    const [updated] = await this.dbService.db
      .update(services)
      .set({ status, updatedAt: new Date() })
      .where(eq(services.id, serviceId))
      .returning();
    if (!updated) throw new NotFoundException('Ilan bulunamadi.');

    await this.notifications.notify(updated.providerId, {
      title: status === 'ACTIVE' ? 'Hizmet İlanınız Onaylandı!' : 'Hizmet İlanı Durumu Güncellendi',
      body: `"${updated.title}" ilanınızın durumu: ${status}`,
      linkUrl: '/freelancer',
    });

    return updated;
  }

  async toggleFavorite(userId: string, serviceId: string) {
    const [existing] = await this.dbService.db
      .select()
      .from(favorites)
      .where(and(eq(favorites.userId, userId), eq(favorites.serviceId, serviceId)))
      .limit(1);

    if (existing) {
      await this.dbService.db.delete(favorites).where(eq(favorites.id, existing.id));
      return { favorited: false, serviceId };
    }

    await this.dbService.db.insert(favorites).values({ userId, serviceId });
    return { favorited: true, serviceId };
  }

  async myFavorites(userId: string) {
    const rows = await this.dbService.db
      .select({
        favoriteId: favorites.id,
        service: services,
        providerName: profiles.displayName,
        providerUsername: users.username,
      })
      .from(favorites)
      .innerJoin(services, eq(services.id, favorites.serviceId))
      .innerJoin(users, eq(users.id, services.providerId))
      .innerJoin(profiles, eq(profiles.userId, services.providerId))
      .where(and(eq(favorites.userId, userId), eq(services.status, 'ACTIVE')))
      .orderBy(desc(favorites.createdAt));

    return rows;
  }
}

@Controller('services')
export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @Get()
  list(
    @Query('categoryId') categoryId?: string,
    @Query('categorySlug') categorySlug?: string,
    @Query('q') q?: string,
    @Query('workMode') workMode?: WorkMode,
    @Query('city') city?: string,
    @Query('status') status?: string,
    @Query('minPrice') minPrice?: string,
    @Query('maxPrice') maxPrice?: string,
    @Query('maxDays') maxDays?: string,
    @Query('minRating') minRating?: string,
    @Query('sort') sort?: string,
  ) {
    return this.servicesService.list({
      categoryId,
      categorySlug,
      q,
      workMode,
      city,
      status,
      minPrice: minPrice ? Number(minPrice) : undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
      maxDays: maxDays ? Number(maxDays) : undefined,
      minRating: minRating ? Number(minRating) : undefined,
      sort,
    });
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  myServices(@CurrentUser() user: AuthUser) {
    return this.servicesService.myServices(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Get('favorites/me')
  myFavorites(@CurrentUser() user: AuthUser) {
    return this.servicesService.myFavorites(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/favorite')
  toggleFavorite(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.servicesService.toggleFavorite(user.id, id);
  }

  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.FREELANCER, UserRole.COMPANY)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateServiceDto) {
    return this.servicesService.create(user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateServiceDto) {
    return this.servicesService.update(user.id, id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id/pause')
  pause(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.servicesService.pauseOrResume(user.id, id, 'PAUSED');
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id/resume')
  resume(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.servicesService.pauseOrResume(user.id, id, 'ACTIVE');
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  archive(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.servicesService.archive(user.id, id);
  }

  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.MODERATOR)
  @Patch(':id/moderate')
  moderate(@Param('id') id: string, @Body() dto: ModerateServiceDto) {
    return this.servicesService.moderate(id, dto.status);
  }

  @Get(':slug')
  getBySlug(@Param('slug') slug: string) {
    return this.servicesService.getBySlug(slug);
  }
}

@Module({
  controllers: [ServicesController],
  providers: [ServicesService],
  exports: [ServicesService],
})
export class ServicesModule {}
