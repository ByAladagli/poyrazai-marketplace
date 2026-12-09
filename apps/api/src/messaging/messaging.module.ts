import {
  BadRequestException,
  Body,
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
import { and, asc, desc, eq, inArray, ne, or } from 'drizzle-orm';
import { IsArray, IsOptional, IsString, IsUUID } from 'class-validator';
import { DatabaseService } from '../database/database.service';
import { conversations, messages, profiles, userBlocks, users } from '../database/schema';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { NotificationsService } from '../notifications/notifications.module';

export class StartConversationDto {
  @IsUUID()
  recipientId!: string;

  @IsOptional()
  @IsUUID()
  orderId?: string;
}

export class SendMessageDto {
  @IsString()
  body!: string;

  @IsOptional()
  @IsArray()
  attachmentUrls?: string[];
}

@Injectable()
export class MessagingService {
  constructor(
    private readonly dbService: DatabaseService,
    private readonly notifications: NotificationsService,
  ) {}

  async startOrGetConversation(userId: string, dto: StartConversationDto) {
    if (userId === dto.recipientId) {
      throw new BadRequestException('Kendinizle konusma baslatamazsiniz.');
    }

    const blocked = await this.dbService.db
      .select()
      .from(userBlocks)
      .where(
        or(
          and(eq(userBlocks.blockerId, userId), eq(userBlocks.blockedId, dto.recipientId)),
          and(eq(userBlocks.blockerId, dto.recipientId), eq(userBlocks.blockedId, userId)),
        ),
      )
      .limit(1);

    if (blocked.length > 0) {
      throw new ForbiddenException('Engellenmis kullanici ile mesajlasamazsiniz.');
    }

    const existing = await this.dbService.db
      .select()
      .from(conversations)
      .where(
        or(
          and(
            eq(conversations.participantOneId, userId),
            eq(conversations.participantTwoId, dto.recipientId),
          ),
          and(
            eq(conversations.participantOneId, dto.recipientId),
            eq(conversations.participantTwoId, userId),
          ),
        ),
      )
      .limit(1);

    if (existing.length > 0) return existing[0];

    const [created] = await this.dbService.db
      .insert(conversations)
      .values({
        participantOneId: userId,
        participantTwoId: dto.recipientId,
        orderId: dto.orderId || null,
      })
      .returning();

    return created;
  }

  async listMyConversations(userId: string) {
    const convs = await this.dbService.db
      .select()
      .from(conversations)
      .where(
        or(
          eq(conversations.participantOneId, userId),
          eq(conversations.participantTwoId, userId),
        ),
      )
      .orderBy(desc(conversations.lastMessageAt));

    if (convs.length === 0) return [];

    const peerIds = Array.from(
      new Set(
        convs.map((c) => (c.participantOneId === userId ? c.participantTwoId : c.participantOneId)),
      ),
    );
    const convIds = convs.map((c) => c.id);

    const [peerUsers, peerProfiles, allMsgs] = await Promise.all([
      this.dbService.db
        .select({ id: users.id, username: users.username })
        .from(users)
        .where(inArray(users.id, peerIds)),
      this.dbService.db
        .select({ userId: profiles.userId, displayName: profiles.displayName, avatarUrl: profiles.avatarUrl })
        .from(profiles)
        .where(inArray(profiles.userId, peerIds)),
      this.dbService.db
        .select()
        .from(messages)
        .where(inArray(messages.conversationId, convIds))
        .orderBy(desc(messages.createdAt)),
    ]);

    const userMap = new Map(peerUsers.map((u) => [u.id, u]));
    const profMap = new Map(peerProfiles.map((p) => [p.userId, p]));

    return convs.map((c) => {
      const peerId = c.participantOneId === userId ? c.participantTwoId : c.participantOneId;
      const peerUser = userMap.get(peerId);
      const peerProf = profMap.get(peerId);
      const convMsgs = allMsgs.filter((m) => m.conversationId === c.id);
      const lastMsg = convMsgs[0] || null;
      const unreadCount = convMsgs.filter((m) => m.senderId !== userId && !m.isRead).length;

      return {
        ...c,
        peer: {
          id: peerId,
          username: peerUser?.username || 'kullanici',
          displayName: peerProf?.displayName || peerUser?.username || 'Kullanıcı',
          avatarUrl: peerProf?.avatarUrl || null,
        },
        lastMessageBody: lastMsg?.body || null,
        unreadCount,
      };
    });
  }

  async sendMessage(conversationId: string, senderId: string, dto: SendMessageDto) {
    const [conv] = await this.dbService.db
      .select()
      .from(conversations)
      .where(eq(conversations.id, conversationId))
      .limit(1);
    if (!conv) throw new NotFoundException('Konusma bulunamadi.');
    if (conv.participantOneId !== senderId && conv.participantTwoId !== senderId) {
      throw new ForbiddenException('Bu konusmaya mesaj gonderme yetkiniz yok.');
    }

    const peerId =
      conv.participantOneId === senderId ? conv.participantTwoId : conv.participantOneId;
    const blocked = await this.dbService.db
      .select({ id: userBlocks.id })
      .from(userBlocks)
      .where(
        or(
          and(eq(userBlocks.blockerId, senderId), eq(userBlocks.blockedId, peerId)),
          and(eq(userBlocks.blockerId, peerId), eq(userBlocks.blockedId, senderId)),
        ),
      )
      .limit(1);
    if (blocked.length > 0) {
      throw new ForbiddenException('Engellenmis kullaniciya mesaj gonderemezsiniz.');
    }

    // Platform Dışı Ödeme / İletişim Kaçağı Kalkanı
    let sanitizedBody = dto.body;
    let shieldTriggered = false;
    const ibanRegex = /\bTR\d{2}[\s\d]{16,26}\b/gi;
    const phoneRegex = /\b(?:\+?90|0)?\s*5\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}\b/g;
    if (ibanRegex.test(sanitizedBody) || phoneRegex.test(sanitizedBody)) {
      shieldTriggered = true;
      sanitizedBody = sanitizedBody
        .replace(ibanRegex, '[IBAN GİZLENDİ - Platform Dışı Ödeme Koruması]')
        .replace(phoneRegex, '[TELEFON GİZLENDİ - Güvenlik Koruması]');
    }

    const [msg] = await this.dbService.db
      .insert(messages)
      .values({
        conversationId,
        senderId,
        body: sanitizedBody,
        attachmentUrls: dto.attachmentUrls || [],
      })
      .returning();

    await this.dbService.db
      .update(conversations)
      .set({ lastMessageAt: new Date() })
      .where(eq(conversations.id, conversationId));

    const recipientId =
      conv.participantOneId === senderId ? conv.participantTwoId : conv.participantOneId;
    await this.notifications.notify(recipientId, {
      title: 'Yeni Mesajınız Var',
      body: sanitizedBody.slice(0, 90),
      linkUrl: '/mesajlar',
    });

    return { ...msg, shieldTriggered };
  }

  async getMessages(conversationId: string, userId: string) {
    const [conv] = await this.dbService.db
      .select()
      .from(conversations)
      .where(eq(conversations.id, conversationId))
      .limit(1);
    if (!conv) throw new NotFoundException('Konusma bulunamadi.');
    if (conv.participantOneId !== userId && conv.participantTwoId !== userId) {
      throw new ForbiddenException('Bu konusmayi goruntuleme yetkiniz yok.');
    }

    await this.dbService.db
      .update(messages)
      .set({ isRead: true })
      .where(
        and(
          eq(messages.conversationId, conversationId),
          ne(messages.senderId, userId),
          eq(messages.isRead, false),
        ),
      );

    return this.dbService.db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(asc(messages.createdAt));
  }

  async blockUser(blockerId: string, blockedId: string) {
    if (blockerId === blockedId) {
      throw new BadRequestException('Kendinizi engelleyemezsiniz.');
    }
    const existing = await this.dbService.db
      .select()
      .from(userBlocks)
      .where(and(eq(userBlocks.blockerId, blockerId), eq(userBlocks.blockedId, blockedId)))
      .limit(1);
    if (existing.length > 0) return existing[0];

    const [created] = await this.dbService.db
      .insert(userBlocks)
      .values({ blockerId, blockedId })
      .returning();
    return created;
  }

  async reportMessage(messageId: string, reporterId: string) {
    const [msg] = await this.dbService.db
      .select()
      .from(messages)
      .where(eq(messages.id, messageId))
      .limit(1);
    if (!msg) throw new NotFoundException('Mesaj bulunamadi.');

    const [conv] = await this.dbService.db
      .select()
      .from(conversations)
      .where(eq(conversations.id, msg.conversationId))
      .limit(1);
    if (!conv || (conv.participantOneId !== reporterId && conv.participantTwoId !== reporterId)) {
      throw new ForbiddenException('Bu mesaji sikayet etme yetkiniz yok.');
    }

    const [updated] = await this.dbService.db
      .update(messages)
      .set({ isReported: true })
      .where(eq(messages.id, messageId))
      .returning();
    return updated;
  }
}

@Controller('messaging')
export class MessagingController {
  constructor(private readonly messagingService: MessagingService) {}

  @UseGuards(JwtAuthGuard)
  @Post('conversations')
  start(@CurrentUser() user: AuthUser, @Body() dto: StartConversationDto) {
    return this.messagingService.startOrGetConversation(user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('conversations')
  list(@CurrentUser() user: AuthUser) {
    return this.messagingService.listMyConversations(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Get('conversations/:id/messages')
  getMessages(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.messagingService.getMessages(id, user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('conversations/:id/messages')
  send(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: SendMessageDto,
  ) {
    return this.messagingService.sendMessage(id, user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Post('block')
  block(@CurrentUser() user: AuthUser, @Body('userId') targetUserId: string) {
    return this.messagingService.blockUser(user.id, targetUserId);
  }

  @UseGuards(JwtAuthGuard)
  @Post('messages/:id/report')
  report(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.messagingService.reportMessage(id, user.id);
  }
}

@Module({
  controllers: [MessagingController],
  providers: [MessagingService],
  exports: [MessagingService],
})
export class MessagingModule {}
