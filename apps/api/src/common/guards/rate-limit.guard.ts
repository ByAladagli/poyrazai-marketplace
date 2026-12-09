import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { CacheService } from '../../cache/cache.module';

export const RATE_LIMIT_KEY = 'rate_limit_opts';

export interface RateLimitOptions {
  limit: number;
  windowSec: number;
}

export const RateLimit = (limit: number, windowSec: number) =>
  SetMetadata(RATE_LIMIT_KEY, { limit, windowSec } satisfies RateLimitOptions);

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly cache: CacheService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const opts = this.reflector.getAllAndOverride<RateLimitOptions | undefined>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!opts) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const cfIp = req.headers['cf-connecting-ip'];
    const clientIp = (Array.isArray(cfIp) ? cfIp[0] : cfIp) || req.ip || 'unknown';
    const routeKey = `${req.method}:${req.route?.path || req.path}`;
    const cacheKey = `rl:${routeKey}:${clientIp}`;

    const current = (await this.cache.get<number>(cacheKey)) || 0;
    if (current >= opts.limit) {
      throw new HttpException(
        'Cok fazla istek gonderildi. Lutfen biraz bekleyin.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    await this.cache.set(cacheKey, current + 1, opts.windowSec);
    return true;
  }
}
