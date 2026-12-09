import { pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { orders } from '../database/schema/orders-finance.schema';

export const sandboxAttempts = pgTable('iyzico_sandbox_attempts', {
  orderId: uuid('order_id').primaryKey().references(() => orders.id, { onDelete: 'cascade' }),
  id: uuid('id').notNull().unique(),
  phase: varchar('phase', { length: 24 }).notNull(),
  url: varchar('url', { length: 1500 }),
  tokenHash: varchar('token_hash', { length: 64 }),
  paymentId: varchar('payment_id', { length: 120 }),
  transactionId: varchar('transaction_id', { length: 120 }),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});
