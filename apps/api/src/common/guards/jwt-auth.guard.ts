import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { eq } from 'drizzle-orm';
import type { Request } from 'express';
import { UserRole } from '@marketplace/shared';
import { DatabaseService } from '../../database/database.service';
import { userRoles, users } from '../../database/schema';
import { AuthUser } from '../decorators/current-user.decorator';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly dbService: DatabaseService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const token = this.extractTokenFromHeader(request);
    if (!token) {
      throw new UnauthorizedException('Oturum acmaniz gerekiyor.');
    }

    try {
      const payload = await this.jwtService.verifyAsync<AuthUser & { sub: string }>(token, {
        secret: process.env.JWT_SECRET || 'dev-super-secret-change-in-production-min-32-chars',
      });

      const [dbUser] = await this.dbService.db
        .select({
          id: users.id,
          isActive: users.isActive,
          isSuspended: users.isSuspended,
          deletedAt: users.deletedAt,
        })
        .from(users)
        .where(eq(users.id, payload.sub))
        .limit(1);

      let resolvedRoles = payload.roles;
      if (dbUser) {
        if (dbUser.deletedAt || !dbUser.isActive || dbUser.isSuspended) {
          throw new UnauthorizedException('Hesabiniz askiya alinmis veya pasif durumda.');
        }
        const liveRoles = await this.dbService.db
          .select({ role: userRoles.role })
          .from(userRoles)
          .where(eq(userRoles.userId, payload.sub));
        if (liveRoles.length > 0) {
          resolvedRoles = Array.from(
            new Set([...(payload.roles || []), ...liveRoles.map((r) => r.role as UserRole)]),
          );
        }
      }

      (request as Request & { user: AuthUser }).user = {
        id: payload.sub,
        email: payload.email,
        roles: resolvedRoles,
      };
    } catch (err) {
      if (err instanceof UnauthorizedException) throw err;
      throw new UnauthorizedException('Gecersiz veya suresi dolmus token.');
    }

    return true;
  }

  private extractTokenFromHeader(request: Request): string | undefined {
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    return type === 'Bearer' ? token : undefined;
  }
}
