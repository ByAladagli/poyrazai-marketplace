import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { eq } from 'drizzle-orm';
import { UserRole } from '@marketplace/shared';
import { DatabaseService } from '../../database/database.service';
import { userRoles, users } from '../../database/schema';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { AuthUser } from '../decorators/current-user.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly dbService: DatabaseService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    let user = request.user as AuthUser | undefined;

    if (!user) {
      const authHeader: string | undefined = request.headers?.authorization;
      const [type, token] = authHeader?.split(' ') ?? [];
      if (type !== 'Bearer' || !token) {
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
        user = { id: payload.sub, email: payload.email, roles: resolvedRoles };
        request.user = user;
      } catch (err) {
        if (err instanceof UnauthorizedException) throw err;
        throw new UnauthorizedException('Gecersiz veya suresi dolmus token.');
      }
    }

    if (user.roles.includes(UserRole.SUPER_ADMIN)) {
      return true;
    }

    const hasRole = requiredRoles.some((role) => user.roles.includes(role));
    if (!hasRole) {
      throw new ForbiddenException('Bu islem icin yetkiniz bulunmuyor.');
    }
    return true;
  }
}
