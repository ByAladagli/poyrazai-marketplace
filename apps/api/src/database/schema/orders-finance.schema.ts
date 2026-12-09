import {
  boolean,
  decimal,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from './users.schema';

export const purchaseModelEnum = pgEnum('purchase_model', [
  'SERVICE_PACKAGE',
  'PROJECT_PROPOSAL',
  'SERVICE_REQUEST',
]);

export const orderStatusEnum = pgEnum('order_status', [
  'CREATED',
  'PAYMENT_PENDING',
  'PAYMENT_VERIFIED',
  'PROVIDER_NOTIFIED',
  'REQUIREMENTS_RECEIVED',
  'IN_PROGRESS',
  'MILESTONE_DELIVERED',
  'DELIVERED',
  'IN_REVIEW',
  'REVISION_REQUESTED',
  'COMPLETED',
  'CANCELLED',
  'DISPUTED',
  'REFUNDED',
]);

// --- Aşama 7: Ortak Sipariş, Teslimat ve Revizyon ---
export const orders = pgTable(
  'orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderNumber: varchar('order_number', { length: 40 }).notNull(),
    purchaseModel: purchaseModelEnum('purchase_model').notNull(),
    sourceId: uuid('source_id').notNull(), // packageId | proposalId | matchId
    categoryId: uuid('category_id').notNull(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    providerId: uuid('provider_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    title: varchar('title', { length: 200 }).notNull(),
    grossAmount: decimal('gross_amount', { precision: 12, scale: 2 }).notNull(),
    commissionRate: decimal('commission_rate', { precision: 5, scale: 2 }).notNull(),
    commissionAmount: decimal('commission_amount', { precision: 12, scale: 2 }).notNull(),
    netProviderAmount: decimal('net_provider_amount', { precision: 12, scale: 2 }).notNull(),
    currency: varchar('currency', { length: 3 }).default('TRY').notNull(),
    revisionLimit: integer('revision_limit').default(1).notNull(),
    revisionsUsed: integer('revisions_used').default(0).notNull(),
    selectedExtras: jsonb('selected_extras').$type<{ key: string; title: string; price: string }[]>().default([]).notNull(),
    requirementsAnswers: jsonb('requirements_answers').$type<Record<string, unknown>>().default({}).notNull(),
    status: orderStatusEnum('status').default('CREATED').notNull(),
    dueAt: timestamp('due_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('orders_number_idx').on(table.orderNumber),
    index('orders_customer_idx').on(table.customerId, table.status),
    index('orders_provider_idx').on(table.providerId, table.status),
  ],
);

export const orderEvents = pgTable(
  'order_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    fromStatus: orderStatusEnum('from_status'),
    toStatus: orderStatusEnum('to_status').notNull(),
    note: text('note'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('order_events_order_idx').on(table.orderId, table.createdAt)],
);

export const deliveries = pgTable('deliveries', {
  id: uuid('id').defaultRandom().primaryKey(),
  orderId: uuid('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'cascade' }),
  providerId: uuid('provider_id')
    .notNull()
    .references(() => users.id, { onDelete: 'restrict' }),
  isFinal: boolean('is_final').default(true).notNull(),
  message: text('message').notNull(),
  fileUrls: jsonb('file_urls').$type<string[]>().default([]).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const revisions = pgTable('revisions', {
  id: uuid('id').defaultRandom().primaryKey(),
  orderId: uuid('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'cascade' }),
  customerId: uuid('customer_id')
    .notNull()
    .references(() => users.id, { onDelete: 'restrict' }),
  reason: text('reason').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// --- Aşama 8: Mesajlaşma ---
export const conversations = pgTable(
  'conversations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'set null' }),
    participantOneId: uuid('participant_one_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    participantTwoId: uuid('participant_two_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('conversations_participants_idx').on(table.participantOneId, table.participantTwoId)],
);

export const messages = pgTable(
  'messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    senderId: uuid('sender_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    attachmentUrls: jsonb('attachment_urls').$type<string[]>().default([]).notNull(),
    isRead: boolean('is_read').default(false).notNull(),
    isReported: boolean('is_reported').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('messages_conv_idx').on(table.conversationId, table.createdAt)],
);

// --- Aşama 9: Çift Taraflı Finans Defteri (Ledger), Ödemeler ve Cüzdan ---
export const ledgerAccounts = pgTable(
  'ledger_accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'restrict' }), // null = platform hesabi
    accountType: varchar('account_type', { length: 40 }).notNull(), // PLATFORM_ESCROW | PLATFORM_COMMISSION | PROVIDER_PENDING | PROVIDER_AVAILABLE
    currency: varchar('currency', { length: 3 }).default('TRY').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('ledger_accounts_owner_type_idx').on(table.ownerId, table.accountType, table.currency)],
);

export const ledgerEntries = pgTable(
  'ledger_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    transactionGroupId: uuid('transaction_group_id').notNull(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => ledgerAccounts.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'restrict' }),
    direction: varchar('direction', { length: 10 }).notNull(), // DEBIT | CREDIT
    amount: decimal('amount', { precision: 12, scale: 2 }).notNull(),
    currency: varchar('currency', { length: 3 }).default('TRY').notNull(),
    description: text('description').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('ledger_entries_account_idx').on(table.accountId, table.createdAt)],
);

export const payments = pgTable('payments', {
  id: uuid('id').defaultRandom().primaryKey(),
  orderId: uuid('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'restrict' }),
  payerId: uuid('payer_id')
    .notNull()
    .references(() => users.id, { onDelete: 'restrict' }),
  provider: varchar('provider', { length: 40 }).default('IYZICO_SANDBOX').notNull(),
  externalPaymentId: varchar('external_payment_id', { length: 120 }),
  amount: decimal('amount', { precision: 12, scale: 2 }).notNull(),
  currency: varchar('currency', { length: 3 }).default('TRY').notNull(),
  status: varchar('status', { length: 30 }).default('PENDING').notNull(), // PENDING | SUCCEEDED | REFUNDED | FAILED
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// --- Aşama 10: Değerlendirme ---
export const reviews = pgTable(
  'reviews',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    reviewerId: uuid('reviewer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    revieweeId: uuid('reviewee_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    overallRating: integer('overall_rating').notNull(),
    qualityRating: integer('quality_rating').notNull(),
    communicationRating: integer('communication_rating').notNull(),
    timelinessRating: integer('timeliness_rating').notNull(),
    comment: text('comment'),
    response: text('response'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('reviews_order_reviewer_idx').on(table.orderId, table.reviewerId)],
);

export const payoutRequests = pgTable(
  'payout_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    providerId: uuid('provider_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    amount: decimal('amount', { precision: 12, scale: 2 }).notNull(),
    currency: varchar('currency', { length: 3 }).default('TRY').notNull(),
    iban: varchar('iban', { length: 64 }).notNull(),
    accountHolder: varchar('account_holder', { length: 120 }).notNull(),
    status: varchar('status', { length: 24 }).default('PENDING').notNull(), // PENDING | PAID | REJECTED
    note: text('note'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
  },
  (table) => [index('payout_requests_provider_idx').on(table.providerId, table.status)],
);
