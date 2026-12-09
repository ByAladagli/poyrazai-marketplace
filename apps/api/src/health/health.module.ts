import { Controller, Get, Module } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { CacheService } from '../cache/cache.module';

@Controller('health')
export class HealthController {
  constructor(
    private readonly db: DatabaseService,
    private readonly cache: CacheService,
  ) {}

  @Get()
  async check() {
    const dbOk = await this.db.ping();
    return {
      status: dbOk ? 'ok' : 'degraded',
      database: {
        connected: dbOk,
        engine: this.db.engine,
      },
      cache: {
        mode: this.cache.isRedisConnected() ? 'redis' : 'in-memory',
      },
      uptimeSeconds: Math.floor(process.uptime()),
    };
  }
}

@Module({
  controllers: [HealthController],
})
export class HealthModule {}
