import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Module,
  NotFoundException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { and, desc, eq, ilike, isNull, or } from 'drizzle-orm';
import { IsBoolean, IsEnum, IsOptional, IsString } from 'class-validator';
import { UserRole } from '@marketplace/shared';
import { DatabaseService } from '../database/database.service';
import { userBlocks, userRoles, users } from '../database/schema';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';

export class ToggleRoleDto {
  @IsEnum([UserRole.CUSTOMER, UserRole.FREELANCER, UserRole.COMPANY])
  role!: UserRole;
}

export class BlockUserDto {
  @IsOptional()
  @IsString()
  reason?: string;
}

export class AdminVerifyUserDto {
  @IsOptional()
  @IsBoolean()
  isIdentityVerified?: boolean;

  @IsOptional()
  @IsBoolean()
  isEmailVerified?: boolean;

  @IsOptional()
  @IsBoolean()
  isSuspended?: boolean;
}

export class UpdatePreferencesDto {
  @IsOptional()
  @IsEnum(['tr-TR', 'en-US', 'de-DE', 'ar-SA'])
  preferredLocale?: string;

  @IsOptional()
  @IsEnum(['TRY', 'USD', 'EUR'])
  preferredCurrency?: string;
}

@Injectable()
export class UsersService {
  constructor(private readonly dbService: DatabaseService) {}

  async addSelfRole(userId: string, role: UserRole) {
    if (![UserRole.CUSTOMER, UserRole.FREELANCER, UserRole.COMPANY].includes(role)) {
      throw new BadRequestException('Bu rol kendi kendinize atanamaz.');
    }
    const existing = await this.dbService.db
      .select()
      .from(userRoles)
      .where(and(eq(userRoles.userId, userId), eq(userRoles.role, role)))
      .limit(1);

    if (existing.length === 0) {
      await this.dbService.db.insert(userRoles).values({ userId, role });
    }

    const allRoles = await this.dbService.db
      .select({ role: userRoles.role })
      .from(userRoles)
      .where(eq(userRoles.userId, userId));

    return { roles: allRoles.map((r) => r.role) };
  }

  async blockUser(blockerId: string, blockedId: string, reason?: string) {
    if (blockerId === blockedId) {
      throw new BadRequestException('Kendinizi engelleyemezsiniz.');
    }
    const [target] = await this.dbService.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, blockedId))
      .limit(1);
    if (!target) throw new NotFoundException('Kullanici bulunamadi.');

    const existing = await this.dbService.db
      .select()
      .from(userBlocks)
      .where(and(eq(userBlocks.blockerId, blockerId), eq(userBlocks.blockedId, blockedId)))
      .limit(1);

    if (existing.length === 0) {
      await this.dbService.db.insert(userBlocks).values({
        blockerId,
        blockedId,
        reason: reason || null,
      });
    }
    return { blocked: true, blockedId };
  }

  async unblockUser(blockerId: string, blockedId: string) {
    await this.dbService.db
      .delete(userBlocks)
      .where(and(eq(userBlocks.blockerId, blockerId), eq(userBlocks.blockedId, blockedId)));
    return { blocked: false, blockedId };
  }

  async requestAccountDeletion(userId: string) {
    await this.dbService.db
      .update(users)
      .set({ isActive: false, deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(users.id, userId));
    return { deleted: true };
  }

  async listUsersForAdmin(search?: string, page = 1, limit = 20) {
    const offset = (Math.max(1, page) - 1) * Math.min(100, limit);
    const whereClause = search
      ? and(
          isNull(users.deletedAt),
          or(
            ilike(users.email, `%${search}%`),
            ilike(users.username, `%${search}%`),
            ilike(users.firstName, `%${search}%`),
          ),
        )
      : isNull(users.deletedAt);

    const rows = await this.dbService.db
      .select({
        id: users.id,
        email: users.email,
        username: users.username,
        firstName: users.firstName,
        lastName: users.lastName,
        isEmailVerified: users.isEmailVerified,
        isIdentityVerified: users.isIdentityVerified,
        isActive: users.isActive,
        isSuspended: users.isSuspended,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(whereClause)
      .orderBy(desc(users.createdAt))
      .limit(Math.min(100, limit))
      .offset(offset);

    return rows;
  }

  async adminUpdateUserStatus(adminId: string, targetUserId: string, dto: AdminVerifyUserDto) {
    if (adminId === targetUserId && dto.isSuspended) {
      throw new ForbiddenException('Kendi admin hesabinizi askiya alamazsiniz.');
    }
    const [updated] = await this.dbService.db
      .update(users)
      .set({
        ...(dto.isIdentityVerified !== undefined ? { isIdentityVerified: dto.isIdentityVerified } : {}),
        ...(dto.isEmailVerified !== undefined ? { isEmailVerified: dto.isEmailVerified } : {}),
        ...(dto.isSuspended !== undefined ? { isSuspended: dto.isSuspended } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, targetUserId))
      .returning({
        id: users.id,
        email: users.email,
        isIdentityVerified: users.isIdentityVerified,
        isEmailVerified: users.isEmailVerified,
        isSuspended: users.isSuspended,
      });

    if (!updated) throw new NotFoundException('Kullanici bulunamadi.');
    return updated;
  }

  async updatePreferences(userId: string, dto: UpdatePreferencesDto) {
    const [updated] = await this.dbService.db
      .update(users)
      .set({
        ...(dto.preferredLocale ? { preferredLocale: dto.preferredLocale } : {}),
        ...(dto.preferredCurrency ? { preferredCurrency: dto.preferredCurrency } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning({
        id: users.id,
        preferredLocale: users.preferredLocale,
        preferredCurrency: users.preferredCurrency,
      });
    if (!updated) throw new NotFoundException('Kullanici bulunamadi.');
    return updated;
  }
}

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @UseGuards(JwtAuthGuard)
  @Post('me/roles')
  addRole(@CurrentUser() user: AuthUser, @Body() dto: ToggleRoleDto) {
    return this.usersService.addSelfRole(user.id, dto.role);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('me/preferences')
  updatePreferences(@CurrentUser() user: AuthUser, @Body() dto: UpdatePreferencesDto) {
    return this.usersService.updatePreferences(user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/block')
  blockUser(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: BlockUserDto) {
    return this.usersService.blockUser(user.id, id, dto.reason);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id/block')
  unblockUser(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.usersService.unblockUser(user.id, id);
  }

  @UseGuards(JwtAuthGuard)
  @Delete('me')
  deleteMe(@CurrentUser() user: AuthUser) {
    return this.usersService.requestAccountDeletion(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.MODERATOR)
  @Get()
  listForAdmin(
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.usersService.listUsersForAdmin(search, Number(page || 1), Number(limit || 20));
  }

  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.MODERATOR)
  @Patch(':id/status')
  adminUpdateStatus(
    @CurrentUser() admin: AuthUser,
    @Param('id') id: string,
    @Body() dto: AdminVerifyUserDto,
  ) {
    return this.usersService.adminUpdateUserStatus(admin.id, id, dto);
  }
}

@Module({
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
