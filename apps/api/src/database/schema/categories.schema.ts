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
  AnyPgColumn,
} from 'drizzle-orm/pg-core';

export const categoryTypeEnum = pgEnum('category_type', ['DIGITAL', 'PHYSICAL']);

export const attributeFieldTypeEnum = pgEnum('attribute_field_type', [
  'TEXT',
  'NUMBER',
  'SELECT',
  'MULTISELECT',
  'BOOLEAN',
  'LOCATION',
]);

export const categories = pgTable(
  'categories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    parentId: uuid('parent_id').references((): AnyPgColumn => categories.id, {
      onDelete: 'set null',
    }),
    name: varchar('name', { length: 120 }).notNull(),
    slug: varchar('slug', { length: 140 }).notNull(),
    description: text('description'),
    categoryType: categoryTypeEnum('category_type').default('DIGITAL').notNull(),
    icon: varchar('icon', { length: 100 }),
    imageUrl: text('image_url'),
    commissionRate: decimal('commission_rate', { precision: 5, scale: 2 }).default('15.00').notNull(),
    minPrice: decimal('min_price', { precision: 12, scale: 2 }),
    maxPrice: decimal('max_price', { precision: 12, scale: 2 }),
    requiredDocuments: jsonb('required_documents').$type<string[]>().default([]).notNull(),
    seoTitle: varchar('seo_title', { length: 160 }),
    seoDescription: varchar('seo_description', { length: 320 }),
    isActive: boolean('is_active').default(true).notNull(),
    sortOrder: integer('sort_order').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('categories_slug_idx').on(table.slug),
    index('categories_parent_idx').on(table.parentId, table.sortOrder),
  ],
);

export const categoryAttributes = pgTable(
  'category_attributes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'cascade' }),
    fieldKey: varchar('field_key', { length: 80 }).notNull(),
    label: varchar('label', { length: 140 }).notNull(),
    fieldType: attributeFieldTypeEnum('field_type').default('TEXT').notNull(),
    options: jsonb('options').$type<string[]>().default([]).notNull(),
    isRequired: boolean('is_required').default(false).notNull(),
    isFilterable: boolean('is_filterable').default(true).notNull(),
    sortOrder: integer('sort_order').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('category_attributes_key_idx').on(table.categoryId, table.fieldKey),
  ],
);
