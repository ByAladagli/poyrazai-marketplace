import { Controller, Get, Injectable, Module, UseGuards } from '@nestjs/common';
import { desc, eq, sql } from 'drizzle-orm';
import { UserRole } from '@marketplace/shared';
import { DatabaseService } from '../database/database.service';
import { auditLogs, categories, orders, projects, serviceRequests, services, users } from '../database/schema';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { FinanceModule, FinanceService } from '../finance/finance.module';

@Injectable()
export class AdminService {
  constructor(
    private readonly dbService: DatabaseService,
    private readonly financeService: FinanceService,
  ) {}

  async getDashboardStats() {
    const db = this.dbService.db;

    const [[userCnt], [activeSrv], [pendingSrv], [openProj], [openReq], [orderAgg]] =
      await Promise.all([
        db.select({ count: sql<number>`COUNT(*)::int` }).from(users),
        db
          .select({ count: sql<number>`COUNT(*)::int` })
          .from(services)
          .where(eq(services.status, 'ACTIVE')),
        db
          .select({ count: sql<number>`COUNT(*)::int` })
          .from(services)
          .where(eq(services.status, 'PENDING_REVIEW')),
        db
          .select({ count: sql<number>`COUNT(*)::int` })
          .from(projects)
          .where(eq(projects.status, 'OPEN')),
        db.select({ count: sql<number>`COUNT(*)::int` }).from(serviceRequests),
        db
          .select({
            count: sql<number>`COUNT(*)::int`,
            volume: sql<string>`COALESCE(SUM(${orders.grossAmount}), 0)`,
          })
          .from(orders),
      ]);

    const [catCnt] = await db.select({ count: sql<number>`COUNT(*)::int` }).from(categories);
    const finance = await this.financeService.getPlatformFinanceSummary();

    return {
      totalUsers: userCnt?.count || 0,
      totalCategories: catCnt?.count || 0,
      activeServices: activeSrv?.count || 0,
      pendingServices: pendingSrv?.count || 0,
      openProjects: openProj?.count || 0,
      totalRequests: openReq?.count || 0,
      totalOrders: orderAgg?.count || 0,
      totalVolume: Number(orderAgg?.volume || 0),
      ...finance,
    };
  }

  async getAuditLogs() {
    return this.dbService.db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(50);
  }
}

@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.MODERATOR, UserRole.FINANCE_MANAGER)
  @Get('dashboard')
  dashboard() {
    return this.adminService.getDashboardStats();
  }

  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.MODERATOR, UserRole.FINANCE_MANAGER)
  @Get('audit-logs')
  auditLogs() {
    return this.adminService.getAuditLogs();
  }
}

@Module({
  imports: [FinanceModule],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
