import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { UserRole } from '@marketplace/shared';

export interface AuthUser {
  id: string;
  email: string;
  roles: UserRole[];
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser => {
    const request = ctx.switchToHttp().getRequest();
    return request.user as AuthUser;
  },
);
