import { Controller, Get, Global, Injectable, Module, Param, Patch, UseGuards } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service';
import { notifications } from '../database/schema';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';

@Injectable()
export class NotificationsService {
  constructor(private readonly dbService: DatabaseService) {}

  async notify(
    userId: string,
    payload: { title: string; body: string; linkUrl?: string },
  ) {
    const [created] = await this.dbService.db
      .insert(notifications)
      .values({
        userId,
        title: payload.title,
        body: payload.body,
        linkUrl: payload.linkUrl || null,
      })
      .returning();
    return created;
  }

  async notifyMany(
    userIds: string[],
    payload: { title: string; body: string; linkUrl?: string },
  ) {
    if (userIds.length === 0) return [];
    return this.dbService.db
      .insert(notifications)
      .values(
        userIds.map((userId) => ({
          userId,
          title: payload.title,
          body: payload.body,
          linkUrl: payload.linkUrl || null,
        })),
      )
      .returning();
  }

  async myNotifications(userId: string) {
    return this.dbService.db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(50);
  }

  async markRead(userId: string, id: string) {
    const [updated] = await this.dbService.db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, id), eq(notifications.userId, userId)))
      .returning();
    return updated || { id, isRead: true };
  }

  async markAllRead(userId: string) {
    await this.dbService.db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)));
    return { markedAll: true };
  }
}

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @UseGuards(JwtAuthGuard)
  @Get('me')
  myNotifications(@CurrentUser() user: AuthUser) {
    return this.notificationsService.myNotifications(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('read-all')
  markAllRead(@CurrentUser() user: AuthUser) {
    return this.notificationsService.markAllRead(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id/read')
  markRead(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.notificationsService.markRead(user.id, id);
  }
}

@Global()
@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
