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
import { users, workModeEnum } from './users.schema';
import { categories } from './categories.schema';

export const listingStatusEnum = pgEnum('listing_status', [
  'DRAFT',
  'PENDING_REVIEW',
  'ACTIVE',
  'PAUSED',
  'REJECTED',
  'ARCHIVED',
]);

export const packageTierEnum = pgEnum('package_tier', ['BASIC', 'STANDARD', 'PREMIUM']);

export const projectStatusEnum = pgEnum('project_status', [
  'OPEN',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
  'DISPUTED',
]);

export const proposalStatusEnum = pgEnum('proposal_status', [
  'PENDING',
  'ACCEPTED',
  'REJECTED',
  'WITHDRAWN',
]);

export const requestStatusEnum = pgEnum('request_status', [
  'OPEN',
  'MATCHING',
  'PROPOSALS_RECEIVED',
  'ASSIGNED',
  'COMPLETED',
  'CANCELLED',
]);

// --- Aşama 4: Hazır Hizmet İlanları (Fiverr / Bionluk) ---
export const services = pgTable(
  'services',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    providerId: uuid('provider_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'restrict' }),
    title: varchar('title', { length: 180 }).notNull(),
    slug: varchar('slug', { length: 200 }).notNull(),
    description: text('description').notNull(),
    scope: text('scope'),
    deliverables: text('deliverables'),
    workMode: workModeEnum('work_mode').default('REMOTE').notNull(),
    city: varchar('city', { length: 100 }),
    coverImageUrl: text('cover_image_url'),
    galleryUrls: jsonb('gallery_urls').$type<string[]>().default([]).notNull(),
    videoUrl: text('video_url'),
    requirementsQuestions: jsonb('requirements_questions')
      .$type<{ key: string; question: string; required: boolean }[]>()
      .default([])
      .notNull(),
    extras: jsonb('extras')
      .$type<{ key: string; title: string; price: string }[]>()
      .default([])
      .notNull(),
    attributeValues: jsonb('attribute_values').$type<Record<string, unknown>>().default({}).notNull(),
    status: listingStatusEnum('status').default('PENDING_REVIEW').notNull(),
    isSponsored: boolean('is_sponsored').default(false).notNull(),
    viewCount: integer('view_count').default(0).notNull(),
    orderCount: integer('order_count').default(0).notNull(),
    averageRating: decimal('average_rating', { precision: 3, scale: 2 }).default('0.00').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('services_slug_idx').on(table.slug),
    index('services_cat_status_idx').on(table.categoryId, table.status),
    index('services_provider_idx').on(table.providerId),
  ],
);

export const servicePackages = pgTable(
  'service_packages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    serviceId: uuid('service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'cascade' }),
    tier: packageTierEnum('tier').notNull(),
    title: varchar('title', { length: 120 }).notNull(),
    description: text('description').notNull(),
    price: decimal('price', { precision: 12, scale: 2 }).notNull(),
    currency: varchar('currency', { length: 3 }).default('TRY').notNull(),
    deliveryDays: integer('delivery_days').notNull(),
    revisionLimit: integer('revision_limit').default(1).notNull(),
    features: jsonb('features').$type<string[]>().default([]).notNull(),
  },
  (table) => [uniqueIndex('service_packages_tier_idx').on(table.serviceId, table.tier)],
);

// --- Aşama 5: Proje Açma ve Teklif (Upwork) ---
export const projects = pgTable(
  'projects',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'restrict' }),
    title: varchar('title', { length: 180 }).notNull(),
    slug: varchar('slug', { length: 200 }).notNull(),
    description: text('description').notNull(),
    requiredSkills: jsonb('required_skills').$type<string[]>().default([]).notNull(),
    budgetType: varchar('budget_type', { length: 20 }).default('FIXED').notNull(), // FIXED | HOURLY
    budgetMin: decimal('budget_min', { precision: 12, scale: 2 }).notNull(),
    budgetMax: decimal('budget_max', { precision: 12, scale: 2 }).notNull(),
    currency: varchar('currency', { length: 3 }).default('TRY').notNull(),
    workMode: workModeEnum('work_mode').default('REMOTE').notNull(),
    city: varchar('city', { length: 100 }),
    deadlineAt: timestamp('deadline_at', { withTimezone: true }),
    proposalDeadlineAt: timestamp('proposal_deadline_at', { withTimezone: true }),
    status: projectStatusEnum('status').default('OPEN').notNull(),
    acceptedProposalId: uuid('accepted_proposal_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('projects_slug_idx').on(table.slug),
    index('projects_cat_status_idx').on(table.categoryId, table.status),
  ],
);

export const proposals = pgTable(
  'proposals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    providerId: uuid('provider_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    price: decimal('price', { precision: 12, scale: 2 }).notNull(),
    currency: varchar('currency', { length: 3 }).default('TRY').notNull(),
    deliveryDays: integer('delivery_days').notNull(),
    coverLetter: text('cover_letter').notNull(),
    workPlan: text('work_plan'),
    portfolioLinks: jsonb('portfolio_links').$type<string[]>().default([]).notNull(),
    validUntil: timestamp('valid_until', { withTimezone: true }),
    status: proposalStatusEnum('status').default('PENDING').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('proposals_project_provider_idx').on(table.projectId, table.providerId),
  ],
);

// --- Aşama 6: Hizmet Talebi ve Eşleştirme (Armut) ---
export const serviceRequests = pgTable(
  'service_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'restrict' }),
    clientRequestId: uuid('client_request_id'),
    title: varchar('title', { length: 180 }).notNull(),
    description: text('description').notNull(),
    city: varchar('city', { length: 100 }).notNull(),
    district: varchar('district', { length: 100 }),
    answers: jsonb('answers').$type<Record<string, unknown>>().default({}).notNull(),
    mediaUrls: jsonb('media_urls').$type<string[]>().default([]).notNull(),
    status: requestStatusEnum('status').default('OPEN').notNull(),
    acceptedMatchId: uuid('accepted_match_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('service_requests_city_cat_idx').on(table.city, table.categoryId, table.status),
    uniqueIndex('service_requests_customer_client_idx').on(table.customerId, table.clientRequestId)],
);

export const requestMatches = pgTable(
  'request_matches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    requestId: uuid('request_id')
      .notNull()
      .references(() => serviceRequests.id, { onDelete: 'cascade' }),
    providerId: uuid('provider_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    matchScore: integer('match_score').default(0).notNull(),
    quotedPrice: decimal('quoted_price', { precision: 12, scale: 2 }),
    currency: varchar('currency', { length: 3 }).default('TRY').notNull(),
    message: text('message'),
    estimatedDays: integer('estimated_days'),
    status: proposalStatusEnum('status').default('PENDING').notNull(),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('request_matches_req_provider_idx').on(table.requestId, table.providerId),
  ],
);

export const favorites = pgTable(
  'favorites',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    serviceId: uuid('service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('favorites_user_service_idx').on(table.userId, table.serviceId)],
);
