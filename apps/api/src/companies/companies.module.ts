import {
  Body,
  ConflictException,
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
import { and, desc, eq, inArray } from 'drizzle-orm';
import { IsOptional, IsString, IsUUID } from 'class-validator';
import { UserRole } from '@marketplace/shared';
import { DatabaseService } from '../database/database.service';
import { companies, companyMembers, companyTasks, profiles, userRoles, users } from '../database/schema';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';

export class CreateCompanyDto {
  @IsString()
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  taxNumber?: string;

  @IsOptional()
  @IsString()
  city?: string;
}

export class AddMemberDto {
  @IsString()
  username!: string;

  @IsOptional()
  @IsString()
  memberRole?: string;
}

export class AssignTaskDto {
  @IsUUID()
  orderId!: string;

  @IsUUID()
  assignedToUserId!: string;

  @IsString()
  title!: string;
}

@Injectable()
export class CompaniesService {
  constructor(private readonly dbService: DatabaseService) {}

  async create(ownerId: string, dto: CreateCompanyDto) {
    const slug = `${dto.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
    const [company] = await this.dbService.db
      .insert(companies)
      .values({
        ownerId,
        name: dto.name.trim(),
        slug,
        description: dto.description || null,
        taxNumber: dto.taxNumber || null,
        city: dto.city || null,
      })
      .returning();

    await this.dbService.db.insert(companyMembers).values({
      companyId: company.id,
      userId: ownerId,
      memberRole: 'OWNER',
    });

    const hasCompanyRole = await this.dbService.db
      .select()
      .from(userRoles)
      .where(and(eq(userRoles.userId, ownerId), eq(userRoles.role, UserRole.COMPANY)))
      .limit(1);
    if (hasCompanyRole.length === 0) {
      await this.dbService.db.insert(userRoles).values({ userId: ownerId, role: UserRole.COMPANY });
    }

    return company;
  }

  async myCompanies(userId: string) {
    const rows = await this.dbService.db
      .select({ company: companies, memberRole: companyMembers.memberRole })
      .from(companyMembers)
      .innerJoin(companies, eq(companies.id, companyMembers.companyId))
      .where(eq(companyMembers.userId, userId));

    if (rows.length === 0) return [];
    const compIds = rows.map((r) => r.company.id);

    const [allMembers, allTasks] = await Promise.all([
      this.dbService.db
        .select({
          id: companyMembers.id,
          companyId: companyMembers.companyId,
          userId: companyMembers.userId,
          memberRole: companyMembers.memberRole,
          username: users.username,
          displayName: profiles.displayName,
        })
        .from(companyMembers)
        .innerJoin(users, eq(users.id, companyMembers.userId))
        .leftJoin(profiles, eq(profiles.userId, companyMembers.userId))
        .where(inArray(companyMembers.companyId, compIds)),
      this.dbService.db
        .select()
        .from(companyTasks)
        .where(inArray(companyTasks.companyId, compIds))
        .orderBy(desc(companyTasks.createdAt)),
    ]);

    return rows.map((r) => ({
      ...r,
      members: allMembers.filter((m) => m.companyId === r.company.id),
      tasks: allTasks.filter((t) => t.companyId === r.company.id),
    }));
  }

  async addMember(companyId: string, requesterId: string, dto: AddMemberDto) {
    const [company] = await this.dbService.db
      .select()
      .from(companies)
      .where(eq(companies.id, companyId))
      .limit(1);
    if (!company) throw new NotFoundException('Firma bulunamadi.');
    if (company.ownerId !== requesterId) {
      throw new ForbiddenException('Sadece firma sahibi calisan ekleyebilir.');
    }

    const [target] = await this.dbService.db
      .select({ id: users.id, username: users.username })
      .from(users)
      .where(eq(users.username, dto.username.toLowerCase()))
      .limit(1);
    if (!target) throw new NotFoundException('Eklenmek istenen kullanici bulunamadi.');

    const existingMember = await this.dbService.db
      .select({ id: companyMembers.id })
      .from(companyMembers)
      .where(and(eq(companyMembers.companyId, companyId), eq(companyMembers.userId, target.id)))
      .limit(1);
    if (existingMember.length > 0) {
      throw new ConflictException('Bu kullanici zaten ekipte.');
    }

    const [member] = await this.dbService.db
      .insert(companyMembers)
      .values({
        companyId,
        userId: target.id,
        memberRole: dto.memberRole || 'SPECIALIST',
      })
      .returning();

    return { ...member, username: target.username };
  }

  async assignTask(companyId: string, requesterId: string, dto: AssignTaskDto) {
    const [company] = await this.dbService.db
      .select()
      .from(companies)
      .where(eq(companies.id, companyId))
      .limit(1);
    if (!company) throw new NotFoundException('Firma bulunamadi.');
    if (company.ownerId !== requesterId) {
      throw new ForbiddenException('Sadece firma sahibi gorev atayabilir.');
    }

    const [task] = await this.dbService.db
      .insert(companyTasks)
      .values({
        companyId,
        orderId: dto.orderId,
        assignedToUserId: dto.assignedToUserId,
        title: dto.title,
      })
      .returning();

    return task;
  }

  async getTasks(companyId: string, userId: string) {
    const [member] = await this.dbService.db
      .select({ id: companyMembers.id })
      .from(companyMembers)
      .where(and(eq(companyMembers.companyId, companyId), eq(companyMembers.userId, userId)))
      .limit(1);
    if (!member) {
      throw new ForbiddenException('Bu firmanin gorevlerini goruntuleme yetkiniz yok.');
    }

    return this.dbService.db
      .select()
      .from(companyTasks)
      .where(eq(companyTasks.companyId, companyId))
      .orderBy(desc(companyTasks.createdAt));
  }
}

@Controller('companies')
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  @UseGuards(JwtAuthGuard)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateCompanyDto) {
    return this.companiesService.create(user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  myCompanies(@CurrentUser() user: AuthUser) {
    return this.companiesService.myCompanies(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/members')
  addMember(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: AddMemberDto,
  ) {
    return this.companiesService.addMember(id, user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/tasks')
  assignTask(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: AssignTaskDto,
  ) {
    return this.companiesService.assignTask(id, user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id/tasks')
  tasks(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.companiesService.getTasks(id, user.id);
  }
}

@Module({
  controllers: [CompaniesController],
  providers: [CompaniesService],
  exports: [CompaniesService],
})
export class CompaniesModule {}
