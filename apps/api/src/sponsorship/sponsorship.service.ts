import {
  BadRequestException, ConflictException, ForbiddenException, Injectable, ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service';
import { SiteContentService } from '../site-content/site-content.module';
import { initialize, parseBuyer, retrieve, type SponsorSettings, sponsorSettings, tokenHash, validToken, validUuid, verifiedHostedNotice } from './sponsor-provider';

type Placement = {
  id: string; phase: 'STARTING'|'OPEN'|'FAILED'|'PAID'; mode: 'LIVE'|'SANDBOX';
  user_id: string; price_kurus: number; duration_days: number;
  checkout_url: string|null; token_digest: string|null; expires_at: Date|string;
  starts_at: Date|string|null; ends_at: Date|string|null;
};
type Card = { username: string; displayName: string; headline: string|null; city: string|null; startsAt: Date; endsAt: Date };
const activeAccount = sql`u.is_active AND NOT u.is_suspended AND u.deleted_at IS NULL`;
const providerProfile = sql`EXISTS (
  SELECT 1 FROM user_roles r WHERE r.user_id = u.id AND r.role IN ('FREELANCER','COMPANY')
) AND length(trim(p.display_name)) > 0`;
const milliseconds = (when: Date|string|null) => when ? new Date(when).getTime() : 0;

@Injectable()
export class SponsorshipService {
  constructor(private readonly dbService: DatabaseService, private readonly site: SiteContentService) {}

  private async legalRevision(cfg: SponsorSettings) {
    if (cfg.mode !== 'LIVE' || !cfg.approvedLegalRevision) return null;
    const published = await this.site.getPublishedSiteContent();
    const {company,pages} = published.content;
    if (published.revision !== cfg.approvedLegalRevision || !published.publishedAt ||
      !company.legalName.trim() || !company.address.trim() || !company.email.trim() ||
      !(['gizlilik-politikasi','kvkk-aydinlatma-metni','kullanim-kosullari','on-bilgilendirme-formu',
          'mesafeli-satis-sozlesmesi','teslimat-ve-iade'] as const).every(key => pages[key]?.body.trim())) return null;
    return published.revision;
  }

  async placements(): Promise<Card[]> {
    const mode = process.env.NODE_ENV === 'production' ? 'LIVE' : sponsorSettings()?.mode;
    if (!mode) return [];
    const result = await this.dbService.db.execute<Card>(sql`
      SELECT u.username, p.display_name AS "displayName", p.headline, p.city,
        x.starts_at AS "startsAt", x.ends_at AS "endsAt"
      FROM sponsor_placements x
      JOIN users u ON u.id=x.user_id JOIN profiles p ON p.user_id=u.id
      WHERE x.mode=${mode} AND x.phase='PAID' AND x.paid_at IS NOT NULL AND x.payment_id IS NOT NULL
        AND x.starts_at <= NOW() AND x.ends_at > NOW() AND ${activeAccount} AND ${providerProfile}
      ORDER BY x.starts_at DESC, x.id ASC
    `);
    return result.rows;
  }

  async me(id: string) {
    const cfg = sponsorSettings();
    const mode = process.env.NODE_ENV === 'production' ? 'LIVE' : (cfg?.mode || 'SANDBOX');
    const db = this.dbService.db;
    const eligible = await db.execute<{email:string}>(sql`
      SELECT u.email FROM users u JOIN profiles p ON p.user_id=u.id
      WHERE u.id=${id} AND ${activeAccount} AND ${providerProfile} LIMIT 1
    `);
    const records = await db.execute<Placement>(sql`
      SELECT * FROM sponsor_placements WHERE user_id=${id} AND mode=${mode}
      ORDER BY (phase='PAID' AND starts_at <= NOW() AND ends_at > NOW()) DESC NULLS LAST, created_at DESC LIMIT 1
    `);
    const row = records.rows[0];
    const now = Date.now();
    let status = 'NONE';
    if (row?.phase === 'PAID') status = milliseconds(row.ends_at) <= now ? 'EXPIRED' : milliseconds(row.starts_at) > now ? 'PENDING' : 'ACTIVE';
    else if (row?.phase === 'FAILED') status = 'FAILED';
    else if (row) status = milliseconds(row.expires_at) <= now ? 'EXPIRED' : 'PENDING';
    const termsRevision = cfg ? await this.legalRevision(cfg) : null;
    return {enabled:Boolean(cfg && eligible.rows.length && (cfg.mode === 'SANDBOX' || termsRevision)), termsRevision, priceKurus:cfg?.priceKurus ?? null, durationDays:cfg?.durationDays ?? null,
      requiresBuyer:cfg?.mode === 'LIVE', status, startsAt:row?.starts_at ?? null, endsAt:row?.ends_at ?? null};
  }

  async checkout(userId: string, value: unknown, ip: string) {
    const cfg = sponsorSettings();
    if (!cfg) throw new ServiceUnavailableException('Sponsorlu profil ödemesi şu anda kapalı.');
    const input = value && typeof value === 'object' ? value as Record<string, unknown> : {};
    if (cfg.mode === 'LIVE') {
      const revision = await this.legalRevision(cfg);
      if (!revision) throw new ServiceUnavailableException('Yayımlanmış ödeme koşulları henüz onaylanmadı.');
      if (input.acceptedTermsRevision !== revision) throw new BadRequestException('Güncel satış ve kişisel veri koşullarını inceleyip onaylayın.');
    }
    if (!validUuid(input.requestId)) throw new BadRequestException('Geçerli bir işlem kimliği gerekli.');
    if (!cfg.fixture && !parseBuyer(input.buyer)) throw new BadRequestException('Ödeme için geçerli fatura bilgileri gerekli.');
    const db = this.dbService.db;
    const result = await db.transaction(async (tx) => {
      const verified = await tx.execute<{email:string}>(sql`
        SELECT u.email FROM users u JOIN profiles p ON p.user_id=u.id
        WHERE u.id=${userId} AND ${activeAccount} AND ${providerProfile} FOR UPDATE OF u
      `);
      if (!verified.rows[0]) throw new ForbiddenException('Vitrine yalnızca yayındaki hizmet veren profilleri eklenebilir.');
      const existing = await tx.execute<Placement>(sql`
        SELECT * FROM sponsor_placements WHERE user_id=${userId} AND mode=${cfg.mode} AND
        (request_id=${input.requestId} OR (expires_at > NOW() AND phase IN ('STARTING','OPEN')))
        ORDER BY (request_id=${input.requestId}) DESC LIMIT 1
      `);
      const old = existing.rows[0];
      if (old) {
        if (old.phase === 'OPEN' && old.checkout_url && milliseconds(old.expires_at) > Date.now()) {
          return {placementId:old.id, checkoutUrl:old.checkout_url, email: verified.rows[0].email};
        }
        throw new ConflictException('Bu ödeme işlemi kullanılmış veya henüz hazırlanıyor.');
      }
      const active = await tx.execute(sql`
        SELECT id FROM sponsor_placements WHERE user_id=${userId} AND mode=${cfg.mode}
          AND phase='PAID' AND ends_at > NOW() LIMIT 1
      `);
      if (active.rows.length) throw new ConflictException('Zaten devam eden bir vitrin reklamınız var.');
      if (cfg.mode === 'LIVE') {
        const recent = await tx.execute(sql`
          SELECT id FROM sponsor_placements WHERE user_id=${userId} AND mode='LIVE'
          AND created_at > (NOW() - interval '5 seconds') LIMIT 1
        `);
        if (recent.rows.length) throw new ConflictException('Yeni bir ödeme bağlantısı için birkaç saniye bekleyin.');
      }
      const placementId = randomUUID();
      await tx.execute(sql`
        INSERT INTO sponsor_placements(id,user_id,request_id,mode,phase,price_kurus,duration_days,expires_at)
        VALUES (${placementId},${userId},${input.requestId},${cfg.mode},'STARTING',${cfg.priceKurus},${cfg.durationDays},
          NOW() + interval '2 minutes')
      `);
      return {placementId, checkoutUrl:null, email:verified.rows[0].email};
    });
    if (result.checkoutUrl) return {checkoutUrl:result.checkoutUrl, placementId:result.placementId};
    try {
      const opened = await initialize(cfg,{id:result.placementId,userId,priceKurus:cfg.priceKurus,email:result.email,buyer:input.buyer,ip});
      const updated = await db.execute(sql`
        UPDATE sponsor_placements SET phase='OPEN', checkout_url=${opened.url}, token_digest=${opened.tokenDigest},
          expires_at=NOW() + (${opened.ttl}::integer * interval '1 second')
        WHERE id=${result.placementId} AND phase='STARTING' RETURNING id
      `);
      if (!updated.rows.length) throw new ConflictException('Ödeme bağlantısı kaydedilemedi.');
      return {checkoutUrl:opened.url, placementId:result.placementId};
    } catch (e) {
      await db.execute(sql`UPDATE sponsor_placements SET phase='FAILED' WHERE id=${result.placementId} AND phase='STARTING'`);
      throw e;
    }
  }

  async webhook(body: unknown, signature: unknown) {
    const cfg = sponsorSettings();
    if (!cfg) throw new ServiceUnavailableException('Sponsorlu profil ödemesi şu anda kapalı.');
    const notice = verifiedHostedNotice(cfg, body, signature);
    if (!notice) throw new ForbiddenException('Ödeme bildirimi doğrulanamadı.');
    if (notice.status !== 'SUCCESS') return;
    const url = new URL(await this.callback(notice.id, notice.token, notice.paymentId));
    if (url.searchParams.get('sponsorship') === 'pending') {
      throw new ServiceUnavailableException('Ödeme incelemede; bildirim yeniden denenebilir.');
    }
  }

  async callback(id: string, token: unknown, expectedPaymentId?: string) {
    const cfg = sponsorSettings();
    if (!cfg) throw new ServiceUnavailableException('Sponsorlu profil ödemesi şu anda kapalı.');
    const finish = (status: 'verified'|'pending'|'invalid') => {
      const returnUrl = new URL(cfg.returnUrl);
      returnUrl.searchParams.set('sponsorship', status);
      return returnUrl.href;
    };
    if (!validUuid(id) || !validToken(token)) return finish('invalid');
    const db = this.dbService.db;
    const selected = await db.execute<Placement>(sql`
      SELECT * FROM sponsor_placements WHERE id=${id} AND mode=${cfg.mode} AND token_digest=${tokenHash(token)}
    `);
    const row = selected.rows[0];
    if (!row || (row.phase !== 'OPEN' && row.phase !== 'PAID')) return finish('invalid');
    if (row.phase === 'PAID') return finish('verified');
    if (cfg.mode === 'LIVE' && !expectedPaymentId) {
      const reserved = await db.execute(sql`
        UPDATE sponsor_placements SET last_browser_check_at=NOW() WHERE id=${id}
        AND (last_browser_check_at IS NULL OR last_browser_check_at < NOW() - interval '3 seconds')
        AND phase='OPEN' RETURNING id
      `);
      if (!reserved.rows.length) return finish('pending');
    }
    const evidence = await retrieve(cfg,{id,token,priceKurus:row.price_kurus});
    if (!evidence) return finish('pending');
    if (expectedPaymentId && expectedPaymentId !== evidence.paymentId) return finish('invalid');
    await db.transaction(async (tx) => {
      // Serialize placement activation for this user; delayed callback never loses confirmed funds.
      await tx.execute(sql`SELECT id FROM users WHERE id=${row.user_id} FOR UPDATE`);
      await tx.execute(sql`
        WITH timing AS (
          SELECT GREATEST(NOW(), COALESCE(MAX(ends_at), NOW())) AS start
          FROM sponsor_placements WHERE user_id=${row.user_id} AND mode=${cfg.mode} AND phase='PAID'
        )
        UPDATE sponsor_placements x SET phase='PAID', payment_id=${evidence.paymentId},
          transaction_id=${evidence.transactionId}, paid_at=NOW(), checkout_url=NULL, starts_at=timing.start,
          ends_at=timing.start + (x.duration_days * interval '1 day')
        FROM timing WHERE x.id=${id} AND x.mode=${cfg.mode} AND x.phase='OPEN' AND x.token_digest=${row.token_digest}
      `);
    });
    return finish('verified');
  }
}
