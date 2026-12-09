import {
  boolean,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
  integer,
  decimal,
  jsonb,
} from 'drizzle-orm/pg-core';

export const userRoleEnum = pgEnum('user_role', [
  'VISITOR',
  'CUSTOMER',
  'FREELANCER',
  'COMPANY',
  'TEAM_MANAGER',
  'MODERATOR',
  'FINANCE_MANAGER',
  'SUPER_ADMIN',
]);

export const workModeEnum = pgEnum('work_mode', ['REMOTE', 'ONSITE', 'HYBRID']);

export const freelancerLevelEnum = pgEnum('freelancer_level', [
  'NEW_MEMBER',
  'EXPERIENCED',
  'PROFESSIONAL',
  'EXPERT_PLUS',
  'ELITE',
]);

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    email: varchar('email', { length: 255 }).notNull(),
    phone: varchar('phone', { length: 32 }),
    passwordHash: text('password_hash').notNull(),
    firstName: varchar('first_name', { length: 100 }).notNull(),
    lastName: varchar('last_name', { length: 100 }).notNull(),
    username: varchar('username', { length: 64 }).notNull(),
    isEmailVerified: boolean('is_email_verified').default(false).notNull(),
    isPhoneVerified: boolean('is_phone_verified').default(false).notNull(),
    isIdentityVerified: boolean('is_identity_verified').default(false).notNull(),
    twoFactorEnabled: boolean('two_factor_enabled').default(false).notNull(),
    twoFactorSecret: text('two_factor_secret'),
    isActive: boolean('is_active').default(true).notNull(),
    isSuspended: boolean('is_suspended').default(false).notNull(),
    preferredLocale: varchar('preferred_locale', { length: 10 }).default('tr-TR').notNull(),
    preferredCurrency: varchar('preferred_currency', { length: 3 }).default('TRY').notNull(),
    lastActiveAt: timestamp('last_active_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('users_email_idx').on(table.email),
    uniqueIndex('users_username_idx').on(table.username),
    index('users_active_idx').on(table.isActive, table.isSuspended),
  ],
);

export const userRoles = pgTable(
  'user_roles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: userRoleEnum('role').notNull(),
    grantedAt: timestamp('granted_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_roles_user_role_idx').on(table.userId, table.role)],
);

export const userSessions = pgTable(
  'user_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    refreshTokenHash: text('refresh_token_hash').notNull(),
    userAgent: text('user_agent'),
    ipAddress: varchar('ip_address', { length: 64 }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('user_sessions_user_idx').on(table.userId)],
);

export const profiles = pgTable(
  'profiles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    displayName: varchar('display_name', { length: 150 }).notNull(),
    headline: varchar('headline', { length: 200 }),
    bio: text('bio'),
    avatarUrl: text('avatar_url'),
    coverUrl: text('cover_url'),
    city: varchar('city', { length: 100 }),
    district: varchar('district', { length: 100 }),
    country: varchar('country', { length: 2 }).default('TR').notNull(),
    whatsappNumber: varchar('whatsapp_number', { length: 32 }),
    workMode: workModeEnum('work_mode').default('REMOTE').notNull(),
    experienceYears: integer('experience_years').default(0).notNull(),
    freelancerLevel: freelancerLevelEnum('freelancer_level').default('NEW_MEMBER').notNull(),
    completedJobsCount: integer('completed_jobs_count').default(0).notNull(),
    averageRating: decimal('average_rating', { precision: 3, scale: 2 }).default('0.00').notNull(),
    reviewCount: integer('review_count').default(0).notNull(),
    responseTimeMinutes: integer('response_time_minutes').default(60).notNull(),
    completionRate: decimal('completion_rate', { precision: 5, scale: 2 }).default('100.00').notNull(),
    cancellationRate: decimal('cancellation_rate', { precision: 5, scale: 2 }).default('0.00').notNull(),
    skills: jsonb('skills').$type<string[]>().default([]).notNull(),
    languages: jsonb('languages').$type<string[]>().default(['Türkçe']).notNull(),
    certifications: jsonb('certifications').$type<{ title: string; issuer: string; year?: number }[]>().default([]).notNull(),
    serviceAreas: jsonb('service_areas').$type<{ city: string; districts?: string[] }[]>().default([]).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('profiles_user_idx').on(table.userId),
    index('profiles_city_idx').on(table.city, table.workMode),
  ],
);

export const userBlocks = pgTable(
  'user_blocks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    blockerId: uuid('blocker_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    blockedId: uuid('blocked_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_blocks_pair_idx').on(table.blockerId, table.blockedId)],
);
