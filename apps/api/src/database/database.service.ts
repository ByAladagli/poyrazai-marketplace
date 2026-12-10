import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePglite, PgliteDatabase } from 'drizzle-orm/pglite';
import { drizzle as drizzlePg, NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as schema from './schema';
import { sponsorshipDdl } from '../sponsorship/sponsorship-ddl';

export type AppDatabase = NodePgDatabase<typeof schema>;

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  public db!: AppDatabase;
  private pglite: PGlite | null = null;
  private pool: Pool | null = null;
  public engine: 'postgres' | 'pglite' = 'pglite';

  async onModuleInit() {
    await this.connect();
  }

  async connect(overrideDataDir?: string) {
    if (this.db) return;

    const databaseUrl = process.env.DATABASE_URL;
    if (databaseUrl && databaseUrl.trim().length > 0 && !overrideDataDir) {
      this.pool = new Pool({ connectionString: databaseUrl });
      this.db = drizzlePg(this.pool, { schema });
      this.engine = 'postgres';
      this.logger.log('PostgreSQL (pg Pool) baglantisi kuruldu.');
    } else {
      const dataDir = overrideDataDir || process.env.PGLITE_DATA_DIR || './data/pglite';
      if (dataDir !== 'memory://') {
        fs.mkdirSync(path.resolve(dataDir), { recursive: true });
      }
      this.pglite = dataDir === 'memory://' ? new PGlite() : new PGlite(dataDir);
      await this.pglite.waitReady;
      this.db = drizzlePglite(this.pglite, { schema }) as unknown as AppDatabase;
      this.engine = 'pglite';
      this.logger.log(`PGlite PostgreSQL motoru baslatildi (${dataDir}).`);
    }

    await this.ensureSchema();
  }

  async ensureSchema() {
    // Temel tablolarin migration olmadan da (ornegin PGlite/test ortaminda) hazir olmasi icin idempotent DDL
    const statements = [
      `DO $$ BEGIN CREATE TYPE user_role AS ENUM ('VISITOR','CUSTOMER','FREELANCER','COMPANY','TEAM_MANAGER','MODERATOR','FINANCE_MANAGER','SUPER_ADMIN'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
      `DO $$ BEGIN CREATE TYPE work_mode AS ENUM ('REMOTE','ONSITE','HYBRID'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
      `DO $$ BEGIN CREATE TYPE freelancer_level AS ENUM ('NEW_MEMBER','EXPERIENCED','PROFESSIONAL','EXPERT_PLUS','ELITE'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
      `CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email VARCHAR(255) NOT NULL,
        phone VARCHAR(32),
        password_hash TEXT NOT NULL,
        first_name VARCHAR(100) NOT NULL,
        last_name VARCHAR(100) NOT NULL,
        username VARCHAR(64) NOT NULL,
        is_email_verified BOOLEAN NOT NULL DEFAULT false,
        is_phone_verified BOOLEAN NOT NULL DEFAULT false,
        is_identity_verified BOOLEAN NOT NULL DEFAULT false,
        two_factor_enabled BOOLEAN NOT NULL DEFAULT false,
        two_factor_secret TEXT,
        is_active BOOLEAN NOT NULL DEFAULT true,
        is_suspended BOOLEAN NOT NULL DEFAULT false,
        preferred_locale VARCHAR(10) NOT NULL DEFAULT 'tr-TR',
        preferred_currency VARCHAR(3) NOT NULL DEFAULT 'TRY',
        last_active_at TIMESTAMPTZ,
        deleted_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE UNIQUE INDEX IF NOT EXISTS users_email_idx ON users(email);`,
      `CREATE UNIQUE INDEX IF NOT EXISTS users_username_idx ON users(username);`,
      `CREATE INDEX IF NOT EXISTS users_active_idx ON users(is_active, is_suspended);`,
      `CREATE TABLE IF NOT EXISTS user_roles (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role user_role NOT NULL,
        granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE UNIQUE INDEX IF NOT EXISTS user_roles_user_role_idx ON user_roles(user_id, role);`,
      `CREATE TABLE IF NOT EXISTS user_sessions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        refresh_token_hash TEXT NOT NULL,
        user_agent TEXT,
        ip_address VARCHAR(64),
        expires_at TIMESTAMPTZ NOT NULL,
        revoked_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE INDEX IF NOT EXISTS user_sessions_user_idx ON user_sessions(user_id);`,
      `CREATE TABLE IF NOT EXISTS profiles (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        display_name VARCHAR(150) NOT NULL,
        headline VARCHAR(200),
        bio TEXT,
        avatar_url TEXT,
        cover_url TEXT,
        city VARCHAR(100),
        district VARCHAR(100),
        country VARCHAR(2) NOT NULL DEFAULT 'TR',
        work_mode work_mode NOT NULL DEFAULT 'REMOTE',
        experience_years INTEGER NOT NULL DEFAULT 0,
        freelancer_level freelancer_level NOT NULL DEFAULT 'NEW_MEMBER',
        completed_jobs_count INTEGER NOT NULL DEFAULT 0,
        average_rating DECIMAL(3,2) NOT NULL DEFAULT 0.00,
        review_count INTEGER NOT NULL DEFAULT 0,
        response_time_minutes INTEGER NOT NULL DEFAULT 60,
        completion_rate DECIMAL(5,2) NOT NULL DEFAULT 100.00,
        cancellation_rate DECIMAL(5,2) NOT NULL DEFAULT 0.00,
        skills JSONB NOT NULL DEFAULT '[]'::jsonb,
        languages JSONB NOT NULL DEFAULT '["Türkçe"]'::jsonb,
        certifications JSONB NOT NULL DEFAULT '[]'::jsonb,
        service_areas JSONB NOT NULL DEFAULT '[]'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE UNIQUE INDEX IF NOT EXISTS profiles_user_idx ON profiles(user_id);`,
      `ALTER TABLE profiles ADD COLUMN IF NOT EXISTS whatsapp_number VARCHAR(32);`,
      `CREATE INDEX IF NOT EXISTS profiles_city_idx ON profiles(city, work_mode);`,
      `CREATE TABLE IF NOT EXISTS user_blocks (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        blocker_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        blocked_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        reason TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE UNIQUE INDEX IF NOT EXISTS user_blocks_pair_idx ON user_blocks(blocker_id, blocked_id);`,
      `DO $$ BEGIN CREATE TYPE category_type AS ENUM ('DIGITAL','PHYSICAL'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
      `DO $$ BEGIN CREATE TYPE attribute_field_type AS ENUM ('TEXT','NUMBER','SELECT','MULTISELECT','BOOLEAN','LOCATION'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
      `CREATE TABLE IF NOT EXISTS categories (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        parent_id UUID REFERENCES categories(id) ON DELETE SET NULL,
        name VARCHAR(120) NOT NULL,
        slug VARCHAR(140) NOT NULL,
        description TEXT,
        category_type category_type NOT NULL DEFAULT 'DIGITAL',
        icon VARCHAR(100),
        image_url TEXT,
        commission_rate DECIMAL(5,2) NOT NULL DEFAULT 15.00,
        min_price DECIMAL(12,2),
        max_price DECIMAL(12,2),
        required_documents JSONB NOT NULL DEFAULT '[]'::jsonb,
        seo_title VARCHAR(160),
        seo_description VARCHAR(320),
        is_active BOOLEAN NOT NULL DEFAULT true,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE UNIQUE INDEX IF NOT EXISTS categories_slug_idx ON categories(slug);`,
      `CREATE INDEX IF NOT EXISTS categories_parent_idx ON categories(parent_id, sort_order);`,
      `CREATE TABLE IF NOT EXISTS category_attributes (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        category_id UUID NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
        field_key VARCHAR(80) NOT NULL,
        label VARCHAR(140) NOT NULL,
        field_type attribute_field_type NOT NULL DEFAULT 'TEXT',
        options JSONB NOT NULL DEFAULT '[]'::jsonb,
        is_required BOOLEAN NOT NULL DEFAULT false,
        is_filterable BOOLEAN NOT NULL DEFAULT true,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE UNIQUE INDEX IF NOT EXISTS category_attributes_key_idx ON category_attributes(category_id, field_key);`,
      `DO $$ BEGIN CREATE TYPE listing_status AS ENUM ('DRAFT','PENDING_REVIEW','ACTIVE','PAUSED','REJECTED','ARCHIVED'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
      `DO $$ BEGIN CREATE TYPE package_tier AS ENUM ('BASIC','STANDARD','PREMIUM'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
      `DO $$ BEGIN CREATE TYPE project_status AS ENUM ('OPEN','IN_PROGRESS','COMPLETED','CANCELLED','DISPUTED'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
      `DO $$ BEGIN CREATE TYPE proposal_status AS ENUM ('PENDING','ACCEPTED','REJECTED','WITHDRAWN'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
      `DO $$ BEGIN CREATE TYPE request_status AS ENUM ('OPEN','MATCHING','PROPOSALS_RECEIVED','ASSIGNED','COMPLETED','CANCELLED'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
      `CREATE TABLE IF NOT EXISTS services (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        provider_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
        title VARCHAR(180) NOT NULL,
        slug VARCHAR(200) NOT NULL,
        description TEXT NOT NULL,
        scope TEXT,
        deliverables TEXT,
        work_mode work_mode NOT NULL DEFAULT 'REMOTE',
        city VARCHAR(100),
        cover_image_url TEXT,
        gallery_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
        video_url TEXT,
        requirements_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
        attribute_values JSONB NOT NULL DEFAULT '{}'::jsonb,
        status listing_status NOT NULL DEFAULT 'PENDING_REVIEW',
        is_sponsored BOOLEAN NOT NULL DEFAULT false,
        view_count INTEGER NOT NULL DEFAULT 0,
        order_count INTEGER NOT NULL DEFAULT 0,
        average_rating DECIMAL(3,2) NOT NULL DEFAULT 0.00,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE UNIQUE INDEX IF NOT EXISTS services_slug_idx ON services(slug);`,
      `ALTER TABLE services ADD COLUMN IF NOT EXISTS extras JSONB NOT NULL DEFAULT '[]'::jsonb;`,
      `CREATE INDEX IF NOT EXISTS services_cat_status_idx ON services(category_id, status);`,
      `CREATE TABLE IF NOT EXISTS service_packages (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        service_id UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE,
        tier package_tier NOT NULL,
        title VARCHAR(120) NOT NULL,
        description TEXT NOT NULL,
        price DECIMAL(12,2) NOT NULL,
        currency VARCHAR(3) NOT NULL DEFAULT 'TRY',
        delivery_days INTEGER NOT NULL,
        revision_limit INTEGER NOT NULL DEFAULT 1,
        features JSONB NOT NULL DEFAULT '[]'::jsonb
      );`,
      `CREATE UNIQUE INDEX IF NOT EXISTS service_packages_tier_idx ON service_packages(service_id, tier);`,
      `CREATE TABLE IF NOT EXISTS projects (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        customer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
        title VARCHAR(180) NOT NULL,
        slug VARCHAR(200) NOT NULL,
        description TEXT NOT NULL,
        required_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
        budget_type VARCHAR(20) NOT NULL DEFAULT 'FIXED',
        budget_min DECIMAL(12,2) NOT NULL,
        budget_max DECIMAL(12,2) NOT NULL,
        currency VARCHAR(3) NOT NULL DEFAULT 'TRY',
        work_mode work_mode NOT NULL DEFAULT 'REMOTE',
        city VARCHAR(100),
        deadline_at TIMESTAMPTZ,
        proposal_deadline_at TIMESTAMPTZ,
        status project_status NOT NULL DEFAULT 'OPEN',
        accepted_proposal_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE UNIQUE INDEX IF NOT EXISTS projects_slug_idx ON projects(slug);`,
      `CREATE TABLE IF NOT EXISTS proposals (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        provider_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        price DECIMAL(12,2) NOT NULL,
        currency VARCHAR(3) NOT NULL DEFAULT 'TRY',
        delivery_days INTEGER NOT NULL,
        cover_letter TEXT NOT NULL,
        work_plan TEXT,
        portfolio_links JSONB NOT NULL DEFAULT '[]'::jsonb,
        valid_until TIMESTAMPTZ,
        status proposal_status NOT NULL DEFAULT 'PENDING',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE UNIQUE INDEX IF NOT EXISTS proposals_project_provider_idx ON proposals(project_id, provider_id);`,
      `CREATE TABLE IF NOT EXISTS service_requests (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        customer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
        title VARCHAR(180) NOT NULL,
        description TEXT NOT NULL,
        city VARCHAR(100) NOT NULL,
        district VARCHAR(100),
        answers JSONB NOT NULL DEFAULT '{}'::jsonb,
        media_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
        status request_status NOT NULL DEFAULT 'OPEN',
        accepted_match_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `ALTER TABLE service_requests ADD COLUMN IF NOT EXISTS client_request_id UUID;`,
      `CREATE UNIQUE INDEX IF NOT EXISTS service_requests_customer_client_idx ON service_requests(customer_id,client_request_id);`,
      `CREATE TABLE IF NOT EXISTS request_matches (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        request_id UUID NOT NULL REFERENCES service_requests(id) ON DELETE CASCADE,
        provider_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        match_score INTEGER NOT NULL DEFAULT 0,
        quoted_price DECIMAL(12,2),
        currency VARCHAR(3) NOT NULL DEFAULT 'TRY',
        message TEXT,
        estimated_days INTEGER,
        status proposal_status NOT NULL DEFAULT 'PENDING',
        responded_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE UNIQUE INDEX IF NOT EXISTS request_matches_req_provider_idx ON request_matches(request_id, provider_id);`,
      `DO $$ BEGIN CREATE TYPE purchase_model AS ENUM ('SERVICE_PACKAGE','PROJECT_PROPOSAL','SERVICE_REQUEST'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
      `DO $$ BEGIN CREATE TYPE order_status AS ENUM ('CREATED','PAYMENT_PENDING','PAYMENT_VERIFIED','PROVIDER_NOTIFIED','REQUIREMENTS_RECEIVED','IN_PROGRESS','MILESTONE_DELIVERED','DELIVERED','IN_REVIEW','REVISION_REQUESTED','COMPLETED','CANCELLED','DISPUTED','REFUNDED'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
      `CREATE TABLE IF NOT EXISTS orders (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        order_number VARCHAR(40) NOT NULL,
        purchase_model purchase_model NOT NULL,
        source_id UUID NOT NULL,
        category_id UUID NOT NULL,
        customer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        provider_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        title VARCHAR(200) NOT NULL,
        gross_amount DECIMAL(12,2) NOT NULL,
        commission_rate DECIMAL(5,2) NOT NULL,
        commission_amount DECIMAL(12,2) NOT NULL,
        net_provider_amount DECIMAL(12,2) NOT NULL,
        currency VARCHAR(3) NOT NULL DEFAULT 'TRY',
        revision_limit INTEGER NOT NULL DEFAULT 1,
        revisions_used INTEGER NOT NULL DEFAULT 0,
        requirements_answers JSONB NOT NULL DEFAULT '{}'::jsonb,
        status order_status NOT NULL DEFAULT 'CREATED',
        due_at TIMESTAMPTZ,
        completed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE UNIQUE INDEX IF NOT EXISTS orders_number_idx ON orders(order_number);`,
      `ALTER TABLE orders ADD COLUMN IF NOT EXISTS selected_extras JSONB NOT NULL DEFAULT '[]'::jsonb;`,
      `CREATE TABLE IF NOT EXISTS order_events (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
        from_status order_status,
        to_status order_status NOT NULL,
        note TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE TABLE IF NOT EXISTS deliveries (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        provider_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        is_final BOOLEAN NOT NULL DEFAULT true,
        message TEXT NOT NULL,
        file_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE TABLE IF NOT EXISTS revisions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        customer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        reason TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE TABLE IF NOT EXISTS conversations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
        participant_one_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        participant_two_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE TABLE IF NOT EXISTS messages (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
        sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        body TEXT NOT NULL,
        attachment_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
        is_read BOOLEAN NOT NULL DEFAULT false,
        is_reported BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE TABLE IF NOT EXISTS ledger_accounts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        owner_id UUID REFERENCES users(id) ON DELETE RESTRICT,
        account_type VARCHAR(40) NOT NULL,
        currency VARCHAR(3) NOT NULL DEFAULT 'TRY',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE UNIQUE INDEX IF NOT EXISTS ledger_accounts_owner_type_idx ON ledger_accounts(owner_id, account_type, currency);`,
      `CREATE TABLE IF NOT EXISTS ledger_entries (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        transaction_group_id UUID NOT NULL,
        account_id UUID NOT NULL REFERENCES ledger_accounts(id) ON DELETE RESTRICT,
        order_id UUID REFERENCES orders(id) ON DELETE RESTRICT,
        direction VARCHAR(10) NOT NULL,
        amount DECIMAL(12,2) NOT NULL,
        currency VARCHAR(3) NOT NULL DEFAULT 'TRY',
        description TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE TABLE IF NOT EXISTS iyzico_sandbox_attempts (
        order_id UUID PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
        id UUID UNIQUE NOT NULL, phase VARCHAR(24) NOT NULL, url VARCHAR(1500),
        token_hash VARCHAR(64), payment_id VARCHAR(120), transaction_id VARCHAR(120),
        expires_at TIMESTAMPTZ, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE TABLE IF NOT EXISTS payments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
        payer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        provider VARCHAR(40) NOT NULL DEFAULT 'IYZICO_SANDBOX',
        external_payment_id VARCHAR(120),
        amount DECIMAL(12,2) NOT NULL,
        currency VARCHAR(3) NOT NULL DEFAULT 'TRY',
        status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE TABLE IF NOT EXISTS reviews (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        reviewer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        reviewee_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        overall_rating INTEGER NOT NULL,
        quality_rating INTEGER NOT NULL,
        communication_rating INTEGER NOT NULL,
        timeliness_rating INTEGER NOT NULL,
        comment TEXT,
        response TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE UNIQUE INDEX IF NOT EXISTS reviews_order_reviewer_idx ON reviews(order_id, reviewer_id);`,
      `DO $$ BEGIN CREATE TYPE dispute_status AS ENUM ('OPEN','UNDER_REVIEW','RESOLVED_REFUND','RESOLVED_RELEASE'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
      `CREATE TABLE IF NOT EXISTS disputes (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        opened_by_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        reason TEXT NOT NULL,
        evidence_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
        status dispute_status NOT NULL DEFAULT 'OPEN',
        resolution_note TEXT,
        resolved_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
        resolved_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE TABLE IF NOT EXISTS companies (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name VARCHAR(160) NOT NULL,
        slug VARCHAR(180) NOT NULL,
        description TEXT,
        tax_number VARCHAR(40),
        city VARCHAR(100),
        logo_url TEXT,
        is_verified BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE UNIQUE INDEX IF NOT EXISTS companies_slug_idx ON companies(slug);`,
      `CREATE TABLE IF NOT EXISTS company_members (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        member_role VARCHAR(40) NOT NULL DEFAULT 'SPECIALIST',
        joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE UNIQUE INDEX IF NOT EXISTS company_members_pair_idx ON company_members(company_id, user_id);`,
      `CREATE TABLE IF NOT EXISTS company_tasks (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
        order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        assigned_to_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title VARCHAR(180) NOT NULL,
        status VARCHAR(30) NOT NULL DEFAULT 'ASSIGNED',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE TABLE IF NOT EXISTS plans (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        code VARCHAR(40) NOT NULL,
        name VARCHAR(100) NOT NULL,
        monthly_price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
        max_services INTEGER NOT NULL DEFAULT 3,
        monthly_proposal_credits INTEGER NOT NULL DEFAULT 10,
        commission_discount_rate DECIMAL(5,2) NOT NULL DEFAULT 0.00,
        allows_team BOOLEAN NOT NULL DEFAULT false,
        is_active BOOLEAN NOT NULL DEFAULT true
      );`,
      `CREATE UNIQUE INDEX IF NOT EXISTS plans_code_idx ON plans(code);`,
      `CREATE TABLE IF NOT EXISTS subscriptions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        plan_id UUID NOT NULL REFERENCES plans(id) ON DELETE RESTRICT,
        remaining_credits INTEGER NOT NULL DEFAULT 10,
        status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
        renews_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE TABLE IF NOT EXISTS coupons (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        code VARCHAR(40) NOT NULL,
        discount_percent INTEGER NOT NULL DEFAULT 10,
        max_uses INTEGER NOT NULL DEFAULT 100,
        used_count INTEGER NOT NULL DEFAULT 0,
        is_active BOOLEAN NOT NULL DEFAULT true,
        expires_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE UNIQUE INDEX IF NOT EXISTS coupons_code_idx ON coupons(code);`,
      `CREATE TABLE IF NOT EXISTS notifications (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title VARCHAR(160) NOT NULL,
        body TEXT NOT NULL,
        link_url TEXT,
        is_read BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE TABLE IF NOT EXISTS blog_posts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        title VARCHAR(200) NOT NULL,
        slug VARCHAR(220) NOT NULL,
        summary TEXT NOT NULL,
        content TEXT NOT NULL,
        is_published BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE UNIQUE INDEX IF NOT EXISTS blog_posts_slug_idx ON blog_posts(slug);`,
      `CREATE TABLE IF NOT EXISTS audit_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
        action VARCHAR(100) NOT NULL,
        target_type VARCHAR(60) NOT NULL,
        target_id UUID,
        details JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE TABLE IF NOT EXISTS payout_requests (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        provider_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        amount NUMERIC(12, 2) NOT NULL,
        currency VARCHAR(3) NOT NULL DEFAULT 'TRY',
        iban VARCHAR(64) NOT NULL,
        account_holder VARCHAR(120) NOT NULL,
        status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
        note TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        processed_at TIMESTAMPTZ
      );`,
      `CREATE INDEX IF NOT EXISTS payout_requests_provider_idx ON payout_requests(provider_id, status);`,
      `CREATE TABLE IF NOT EXISTS favorites (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        service_id UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`,
      `CREATE UNIQUE INDEX IF NOT EXISTS favorites_user_service_idx ON favorites(user_id, service_id);`,
    ];

    for (const sql of [...statements, ...sponsorshipDdl]) {
      await this.executeRaw(sql);
    }
  }

  async executeRaw(sql: string) {
    if (this.pglite) {
      return this.pglite.exec(sql);
    }
    if (this.pool) {
      return this.pool.query(sql);
    }
    throw new Error('Veritabani baglantisi hazir degil.');
  }

  async ping(): Promise<boolean> {
    try {
      await this.executeRaw('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }

  async onModuleDestroy() {
    if (this.pglite) {
      await this.pglite.close();
      this.pglite = null;
    }
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
    }
  }
}
