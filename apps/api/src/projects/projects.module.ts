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
  Query,
  UseGuards,
} from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { IsArray, IsEnum, IsInt, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { UserRole, WorkMode } from '@marketplace/shared';
import { DatabaseService } from '../database/database.service';
import { categories, profiles, projects, proposals, subscriptions, users } from '../database/schema';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { NotificationsService } from '../notifications/notifications.module';

export class CreateProjectDto {
  @IsUUID()
  categoryId!: string;

  @IsString()
  title!: string;

  @IsString()
  description!: string;

  @IsOptional()
  @IsArray()
  requiredSkills?: string[];

  @IsOptional()
  @IsEnum(['FIXED', 'HOURLY'])
  budgetType?: 'FIXED' | 'HOURLY';

  @IsString()
  budgetMin!: string;

  @IsString()
  budgetMax!: string;

  @IsOptional()
  @IsEnum(WorkMode)
  workMode?: WorkMode;

  @IsOptional()
  @IsString()
  city?: string;
}

export class CreateProposalDto {
  @IsString()
  price!: string;

  @IsInt()
  @Min(1)
  deliveryDays!: number;

  @IsString()
  coverLetter!: string;

  @IsOptional()
  @IsString()
  workPlan?: string;

  @IsOptional()
  @IsArray()
  portfolioLinks?: string[];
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
export class ProjectsService {
  constructor(
    private readonly dbService: DatabaseService,
    private readonly notifications: NotificationsService,
  ) {}

  async createProject(customerId: string, dto: CreateProjectDto) {
    const [cat] = await this.dbService.db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.id, dto.categoryId))
      .limit(1);
    if (!cat) throw new NotFoundException('Kategori bulunamadi.');

    const slug = `${slugify(dto.title)}-${Date.now().toString(36)}`;
    const [created] = await this.dbService.db
      .insert(projects)
      .values({
        customerId,
        categoryId: dto.categoryId,
        title: dto.title.trim(),
        slug,
        description: dto.description,
        requiredSkills: dto.requiredSkills || [],
        budgetType: dto.budgetType || 'FIXED',
        budgetMin: dto.budgetMin,
        budgetMax: dto.budgetMax,
        workMode: dto.workMode || WorkMode.REMOTE,
        city: dto.city || null,
        status: 'OPEN',
      })
      .returning();

    return created;
  }

  async listOpenProjects(categoryId?: string) {
    const conditions = [eq(projects.status, 'OPEN')];
    if (categoryId) conditions.push(eq(projects.categoryId, categoryId));

    return this.dbService.db
      .select({
        project: projects,
        customerUsername: users.username,
        customerName: profiles.displayName,
        categoryName: categories.name,
      })
      .from(projects)
      .innerJoin(users, eq(users.id, projects.customerId))
      .innerJoin(profiles, eq(profiles.userId, projects.customerId))
      .innerJoin(categories, eq(categories.id, projects.categoryId))
      .where(and(...conditions))
      .orderBy(desc(projects.createdAt))
      .limit(30);
  }

  async myProjects(customerId: string) {
    const myProjs = await this.dbService.db
      .select()
      .from(projects)
      .where(eq(projects.customerId, customerId))
      .orderBy(desc(projects.createdAt));

    const results = [];
    for (const p of myProjs) {
      const props = await this.dbService.db
        .select({
          proposal: proposals,
          providerUsername: users.username,
          providerName: profiles.displayName,
          providerRating: profiles.averageRating,
        })
        .from(proposals)
        .innerJoin(users, eq(users.id, proposals.providerId))
        .innerJoin(profiles, eq(profiles.userId, proposals.providerId))
        .where(eq(proposals.projectId, p.id))
        .orderBy(desc(proposals.createdAt));
      results.push({ ...p, proposals: props });
    }
    return results;
  }

  async submitProposal(projectId: string, providerId: string, dto: CreateProposalDto) {
    const [proj] = await this.dbService.db
      .select()
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);
    if (!proj) throw new NotFoundException('Proje bulunamadi.');
    if (proj.status !== 'OPEN') throw new BadRequestException('Proje teklife kapali.');
    if (proj.customerId === providerId) {
      throw new BadRequestException('Kendi projenize teklif veremezsiniz.');
    }

    const existing = await this.dbService.db
      .select({ id: proposals.id })
      .from(proposals)
      .where(and(eq(proposals.projectId, projectId), eq(proposals.providerId, providerId)))
      .limit(1);
    if (existing.length > 0) {
      throw new ConflictException('Bu projeye zaten teklif gonderdiniz.');
    }

    // Aylik Teklif Kredisi Kontrolu ve Dusumu
    const [activeSub] = await this.dbService.db
      .select()
      .from(subscriptions)
      .where(and(eq(subscriptions.userId, providerId), eq(subscriptions.status, 'ACTIVE')))
      .orderBy(desc(subscriptions.createdAt))
      .limit(1);

    if (activeSub) {
      if (activeSub.remainingCredits <= 0) {
        throw new BadRequestException('Aylik teklif krediniz tukendi. Planinizi yukseltebilirsiniz.');
      }
      await this.dbService.db
        .update(subscriptions)
        .set({ remainingCredits: activeSub.remainingCredits - 1 })
        .where(eq(subscriptions.id, activeSub.id));
    }

    const [created] = await this.dbService.db
      .insert(proposals)
      .values({
        projectId,
        providerId,
        price: dto.price,
        deliveryDays: dto.deliveryDays,
        coverLetter: dto.coverLetter,
        workPlan: dto.workPlan || null,
        portfolioLinks: dto.portfolioLinks || [],
      })
      .returning();

    await this.notifications.notify(proj.customerId, {
      title: 'Projenize Yeni Teklif Geldi',
      body: `"${proj.title}" projesi için ₺${dto.price} teklif gönderildi.`,
      linkUrl: '/musteri',
    });

    return created;
  }

  async listProposalsForProject(projectId: string, requesterId: string) {
    const [proj] = await this.dbService.db
      .select()
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);
    if (!proj) throw new NotFoundException('Proje bulunamadi.');
    if (proj.customerId !== requesterId) {
      throw new ForbiddenException('Teklifleri sadece proje sahibi karsilastirabilir.');
    }

    return this.dbService.db
      .select({
        proposal: proposals,
        providerUsername: users.username,
        providerName: profiles.displayName,
        providerRating: profiles.averageRating,
        providerCompletedJobs: profiles.completedJobsCount,
        providerExperienceYears: profiles.experienceYears,
      })
      .from(proposals)
      .innerJoin(users, eq(users.id, proposals.providerId))
      .innerJoin(profiles, eq(profiles.userId, proposals.providerId))
      .where(eq(proposals.projectId, projectId))
      .orderBy(desc(profiles.averageRating));
  }

  async acceptProposal(projectId: string, proposalId: string, customerId: string) {
    const [proj] = await this.dbService.db
      .select()
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);
    if (!proj) throw new NotFoundException('Proje bulunamadi.');
    if (proj.customerId !== customerId) {
      throw new ForbiddenException('Sadece proje sahibi teklif kabul edebilir.');
    }
    if (proj.status !== 'OPEN') {
      throw new BadRequestException('Proje artik acik degil.');
    }

    const [prop] = await this.dbService.db
      .select()
      .from(proposals)
      .where(and(eq(proposals.id, proposalId), eq(proposals.projectId, projectId)))
      .limit(1);
    if (!prop) throw new NotFoundException('Teklif bulunamadi.');

    await this.dbService.db
      .update(proposals)
      .set({ status: 'REJECTED', updatedAt: new Date() })
      .where(eq(proposals.projectId, projectId));

    const [accepted] = await this.dbService.db
      .update(proposals)
      .set({ status: 'ACCEPTED', updatedAt: new Date() })
      .where(eq(proposals.id, proposalId))
      .returning();

    await this.dbService.db
      .update(projects)
      .set({ status: 'IN_PROGRESS', acceptedProposalId: proposalId, updatedAt: new Date() })
      .where(eq(projects.id, projectId));

    await this.notifications.notify(prop.providerId, {
      title: 'Teklifiniz Kabul Edildi!',
      body: `"${proj.title}" projesi için teklifiniz seçildi.`,
      linkUrl: '/freelancer',
    });

    return { projectId, acceptedProposal: accepted };
  }

  async closeProject(projectId: string, customerId: string) {
    const [proj] = await this.dbService.db
      .select()
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);
    if (!proj) throw new NotFoundException('Proje bulunamadi.');
    if (proj.customerId !== customerId) {
      throw new ForbiddenException('Sadece proje sahibi kapatabilir.');
    }
    if (proj.status !== 'OPEN') {
      throw new BadRequestException('Sadece acik projeler kapatilabilir.');
    }
    const [updated] = await this.dbService.db
      .update(projects)
      .set({ status: 'CANCELLED', updatedAt: new Date() })
      .where(eq(projects.id, projectId))
      .returning();
    return updated;
  }
}

@Controller('projects')
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Get()
  list(@Query('categoryId') categoryId?: string) {
    return this.projectsService.listOpenProjects(categoryId);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  myProjects(@CurrentUser() user: AuthUser) {
    return this.projectsService.myProjects(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.CUSTOMER, UserRole.COMPANY)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateProjectDto) {
    return this.projectsService.createProject(user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.FREELANCER, UserRole.COMPANY)
  @Post(':id/proposals')
  submitProposal(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: CreateProposalDto,
  ) {
    return this.projectsService.submitProposal(id, user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id/proposals')
  listProposals(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.projectsService.listProposalsForProject(id, user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/proposals/:proposalId/accept')
  acceptProposal(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('proposalId') proposalId: string,
  ) {
    return this.projectsService.acceptProposal(id, proposalId, user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id/close')
  close(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.projectsService.closeProject(id, user.id);
  }
}

@Module({
  controllers: [ProjectsController],
  providers: [ProjectsService],
  exports: [ProjectsService],
})
export class ProjectsModule {}
