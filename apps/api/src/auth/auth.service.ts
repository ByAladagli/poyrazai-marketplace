import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomInt } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import { eq, or, isNull, and } from 'drizzle-orm';
import { UserRole } from '@marketplace/shared';
import { DatabaseService } from '../database/database.service';
import { CacheService } from '../cache/cache.module';
import { profiles, userRoles, users, userSessions } from '../database/schema';
import { LoginDto, RegisterDto } from './dto/auth.dto';

const ALLOWED_SIGNUP_ROLES = new Set<UserRole>([
  UserRole.CUSTOMER,
  UserRole.FREELANCER,
  UserRole.COMPANY,
]);

@Injectable()
export class AuthService {
  constructor(
    private readonly dbService: DatabaseService,
    private readonly jwtService: JwtService,
    private readonly cache: CacheService,
  ) {}

  private get accessSecret() {
    return process.env.JWT_SECRET || 'dev-super-secret-change-in-production-min-32-chars';
  }

  private get refreshSecret() {
    return process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret-change-in-production-min-32-chars';
  }

  async register(dto: RegisterDto, meta?: { ip?: string; userAgent?: string }) {
    const db = this.dbService.db;
    const normalizedEmail = dto.email.trim().toLowerCase();
    const normalizedUsername = dto.username.trim().toLowerCase();

    const existing = await db
      .select({ id: users.id, email: users.email, username: users.username })
      .from(users)
      .where(or(eq(users.email, normalizedEmail), eq(users.username, normalizedUsername)))
      .limit(1);

    if (existing.length > 0) {
      throw new ConflictException('Bu e-posta veya kullanici adi zaten kayitli.');
    }

    const requestedRoles = dto.roles && dto.roles.length > 0 ? dto.roles : [UserRole.CUSTOMER];
    for (const r of requestedRoles) {
      if (!ALLOWED_SIGNUP_ROLES.has(r)) {
        throw new BadRequestException(`Kayit sirasinda bu rol atanamaz: ${r}`);
      }
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const [createdUser] = await db
      .insert(users)
      .values({
        email: normalizedEmail,
        username: normalizedUsername,
        firstName: dto.firstName.trim(),
        lastName: dto.lastName.trim(),
        phone: dto.phone?.trim() || null,
        passwordHash,
      })
      .returning();

    const uniqueRoles = Array.from(new Set(requestedRoles));
    await db
      .insert(userRoles)
      .values(uniqueRoles.map((role) => ({ userId: createdUser.id, role })));

    await db.insert(profiles).values({
      userId: createdUser.id,
      displayName: `${createdUser.firstName} ${createdUser.lastName}`,
    });

    const tokens = await this.issueTokens(createdUser.id, createdUser.email, uniqueRoles, meta);

    return {
      user: this.sanitizeUser(createdUser, uniqueRoles),
      ...tokens,
    };
  }

  async login(dto: LoginDto, meta?: { ip?: string; userAgent?: string }) {
    const db = this.dbService.db;
    const identifier = dto.identifier.trim().toLowerCase();

    const [user] = await db
      .select()
      .from(users)
      .where(and(or(eq(users.email, identifier), eq(users.username, identifier)), isNull(users.deletedAt)))
      .limit(1);

    if (!user) {
      throw new UnauthorizedException('Gecersiz kullanici bilgisi veya parola.');
    }
    if (!user.isActive || user.isSuspended) {
      throw new UnauthorizedException('Hesabiniz askiya alinmis veya pasif durumda.');
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Gecersiz kullanici bilgisi veya parola.');
    }

    const roleRows = await db
      .select({ role: userRoles.role })
      .from(userRoles)
      .where(eq(userRoles.userId, user.id));
    const roles = roleRows.map((r) => r.role as UserRole);

    await db
      .update(users)
      .set({ lastActiveAt: new Date(), updatedAt: new Date() })
      .where(eq(users.id, user.id));

    const tokens = await this.issueTokens(user.id, user.email, roles, meta);

    return {
      user: this.sanitizeUser(user, roles),
      ...tokens,
    };
  }

  async refresh(refreshToken: string, meta?: { ip?: string; userAgent?: string }) {
    let payload: { sub: string; sessionId: string; email: string };
    try {
      payload = await this.jwtService.verifyAsync(refreshToken, { secret: this.refreshSecret });
    } catch {
      throw new UnauthorizedException('Gecersiz refresh token.');
    }

    const db = this.dbService.db;
    const [session] = await db
      .select()
      .from(userSessions)
      .where(and(eq(userSessions.id, payload.sessionId), isNull(userSessions.revokedAt)))
      .limit(1);

    if (!session || session.expiresAt < new Date()) {
      throw new UnauthorizedException('Oturum suresi dolmus veya iptal edilmis.');
    }

    const tokenMatches = await bcrypt.compare(refreshToken, session.refreshTokenHash);
    if (!tokenMatches) {
      throw new UnauthorizedException('Refresh token dogrulanamadi.');
    }

    await db
      .update(userSessions)
      .set({ revokedAt: new Date() })
      .where(eq(userSessions.id, session.id));

    const roleRows = await db
      .select({ role: userRoles.role })
      .from(userRoles)
      .where(eq(userRoles.userId, payload.sub));
    const roles = roleRows.map((r) => r.role as UserRole);

    return this.issueTokens(payload.sub, payload.email, roles, meta);
  }

  async logout(refreshToken: string) {
    try {
      const payload = await this.jwtService.verifyAsync<{ sessionId: string }>(refreshToken, {
        secret: this.refreshSecret,
      });
      await this.dbService.db
        .update(userSessions)
        .set({ revokedAt: new Date() })
        .where(eq(userSessions.id, payload.sessionId));
    } catch {
      // Token gecersiz olsa bile logout idempotent olmali
    }
    return { loggedOut: true };
  }

  async getMe(userId: string) {
    const db = this.dbService.db;
    const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!user) {
      throw new UnauthorizedException('Kullanici bulunamadi.');
    }
    const roleRows = await db
      .select({ role: userRoles.role })
      .from(userRoles)
      .where(eq(userRoles.userId, userId));
    const roles = roleRows.map((r) => r.role as UserRole);
    const [profile] = await db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1);

    return {
      ...this.sanitizeUser(user, roles),
      profile: profile || null,
    };
  }

  async forgotPassword(email: string) {
    const normalized = email.trim().toLowerCase();
    const [user] = await this.dbService.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, normalized))
      .limit(1);

    const code = randomInt(100000, 1000000).toString();
    if (user) {
      await this.cache.set(`pwd_reset:${normalized}`, code, 900);
    }

    return {
      sent: true,
      message: 'Eğer hesap kayıtlıysa parola sıfırlama kodu oluşturuldu.',
      ...(process.env.NODE_ENV !== 'production' ? { devCode: code } : {}),
    };
  }

  async resetPassword(email: string, code: string, newPassword: string) {
    const normalized = email.trim().toLowerCase();
    const saved = await this.cache.get<string>(`pwd_reset:${normalized}`);
    if (!saved || saved !== code.trim()) {
      throw new BadRequestException('Sıfırlama kodu geçersiz veya süresi dolmuş.');
    }

    const [user] = await this.dbService.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, normalized))
      .limit(1);
    if (!user) throw new BadRequestException('Kullanıcı bulunamadı.');

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await this.dbService.db
      .update(users)
      .set({ passwordHash, updatedAt: new Date() })
      .where(eq(users.id, user.id));

    await this.dbService.db
      .update(userSessions)
      .set({ revokedAt: new Date() })
      .where(eq(userSessions.userId, user.id));

    await this.cache.del(`pwd_reset:${normalized}`);
    return { reset: true };
  }

  async requestEmailVerification(userId: string) {
    const code = randomInt(100000, 1000000).toString();
    await this.cache.set(`email_verify:${userId}`, code, 900);
    return {
      sent: true,
      ...(process.env.NODE_ENV !== 'production' ? { devCode: code } : {}),
    };
  }

  async confirmEmailVerification(userId: string, code: string) {
    const saved = await this.cache.get<string>(`email_verify:${userId}`);
    if (!saved || saved !== code.trim()) {
      throw new BadRequestException('Doğrulama kodu geçersiz.');
    }
    await this.dbService.db
      .update(users)
      .set({ isEmailVerified: true, updatedAt: new Date() })
      .where(eq(users.id, userId));
    await this.cache.del(`email_verify:${userId}`);
    return { isEmailVerified: true };
  }

  private async issueTokens(
    userId: string,
    email: string,
    roles: UserRole[],
    meta?: { ip?: string; userAgent?: string },
  ) {
    const accessToken = await this.jwtService.signAsync(
      { sub: userId, email, roles },
      { secret: this.accessSecret, expiresIn: (process.env.JWT_EXPIRES_IN || '15m') as '15m' },
    );

    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const [session] = await this.dbService.db
      .insert(userSessions)
      .values({
        userId,
        refreshTokenHash: 'pending',
        ipAddress: meta?.ip || null,
        userAgent: meta?.userAgent || null,
        expiresAt,
      })
      .returning();

    const refreshToken = await this.jwtService.signAsync(
      { sub: userId, email, sessionId: session.id },
      { secret: this.refreshSecret, expiresIn: (process.env.JWT_REFRESH_EXPIRES_IN || '7d') as '7d' },
    );

    const refreshTokenHash = await bcrypt.hash(refreshToken, 8);
    await this.dbService.db
      .update(userSessions)
      .set({ refreshTokenHash })
      .where(eq(userSessions.id, session.id));

    return { accessToken, refreshToken };
  }

  private sanitizeUser(user: typeof users.$inferSelect, roles: UserRole[]) {
    return {
      id: user.id,
      email: user.email,
      username: user.username,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      isEmailVerified: user.isEmailVerified,
      isPhoneVerified: user.isPhoneVerified,
      isIdentityVerified: user.isIdentityVerified,
      twoFactorEnabled: user.twoFactorEnabled,
      preferredLocale: user.preferredLocale,
      preferredCurrency: user.preferredCurrency,
      roles,
      createdAt: user.createdAt,
    };
  }
}
