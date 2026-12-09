import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Header, Injectable, Module, Put, UseGuards } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { COMPANY_FIELDS, DEFAULT_SITE_CONTENT, SITE_PAGE_KEYS, type PublicSiteContent, type SiteContent, type SiteContentEditorState, UserRole } from '@marketplace/shared';
import { DatabaseService } from '../database/database.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';

type Dictionary = Record<string, unknown>;
function object(value: unknown, allowed: string[]): Dictionary {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException('Geçersiz içerik.');
  if (Object.keys(value).some((key) => !allowed.includes(key))) throw new BadRequestException('Bilinmeyen bir içerik alanı gönderildi.');
  return value as Dictionary;
}
function str(value: unknown, max: number, label: string, required = false): string {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) {
    throw new BadRequestException(label + ' alanını kontrol edin (en çok ' + max + ' karakter).');
  }
  return value.trim();
}
function image(value: unknown) {
  const data = str(value, 33000, 'Logo');
  if (!data) return data;
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(data);
  if (!match) throw new BadRequestException('Logo PNG, JPEG veya WebP olmalıdır.');
  const bytes = Buffer.from(match[2]!, 'base64');
  if (bytes.toString('base64') !== match[2]) throw new BadRequestException('Logo verisi geçersiz.');
  const head = bytes.subarray(0, 12).toString('hex');
  const content = match[1] === 'png' ? head.startsWith('89504e470d0a1a0a')
    : match[1] === 'jpeg' ? head.startsWith('ffd8ff')
    : head.startsWith('52494646') && head.endsWith('57454250');
  if (!content || bytes.length < 24 || bytes.length > 24576) throw new BadRequestException('Logo içeriği veya boyutu geçersiz.');
  return data;
}
function normalize(value: unknown): SiteContent {
  const source = object(value, ['brandName','brandDescription','logoData','footerNote','heroBadge','heroTitle','heroSubtitle','heroSearchButton','company','pages']);
  const company = object(source.company, Object.keys(COMPANY_FIELDS));
  const pages = object(source.pages, SITE_PAGE_KEYS);
  const normalizedCompany = Object.fromEntries(Object.entries(COMPANY_FIELDS).map(([key,label]) => [key, str(company[key], key === 'address' ? 480 : 180, label)])) as SiteContent['company'];
  for (const key of ['email','kep'] as const) if (normalizedCompany[key] && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedCompany[key])) throw new BadRequestException(COMPANY_FIELDS[key] + ' geçerli görünmüyor.');
  if (normalizedCompany.taxNumber && !/^\d{10}$/.test(normalizedCompany.taxNumber)) throw new BadRequestException('Firmanın 10 haneli VKN’sini girin; kişisel T.C. numarası yayımlanmaz.');
  if (normalizedCompany.mersisNumber && !/^\d{16}$/.test(normalizedCompany.mersisNumber)) throw new BadRequestException('MERSİS numarası 16 haneli olmalıdır.');
  if (normalizedCompany.siteUrl) {
    let url: URL;
    try { url = new URL(normalizedCompany.siteUrl); } catch { throw new BadRequestException('Web adresi geçersiz.'); }
    if (url.protocol !== 'https:' || url.username || url.password) throw new BadRequestException('Web adresi https:// ile başlamalıdır.');
  }
  const normalized: SiteContent = {
    brandName: str(source.brandName, 80, 'Marka adı', true),
    brandDescription: str(source.brandDescription, 240, 'Marka açıklaması'),
    logoData: image(source.logoData),
    footerNote: str(source.footerNote, 240, 'Alt bilgi notu'),
    heroBadge: str(source.heroBadge, 110, 'Ana sayfa üst etiketi'),
    heroTitle: str(source.heroTitle, 130, 'Ana sayfa başlığı'),
    heroSubtitle: str(source.heroSubtitle, 420, 'Ana sayfa açıklaması'),
    heroSearchButton: str(source.heroSearchButton, 50, 'Arama düğmesi'),
    company: normalizedCompany,
    pages: Object.fromEntries(SITE_PAGE_KEYS.map(key => {
      const entry = object(pages[key], ['title','label','body']);
      return [key, { title: str(entry.title,140,'Sayfa başlığı',true), label: str(entry.label,80,'Üst etiket'), body: str(entry.body,20000,'Sayfa metni') }];
    })) as SiteContent['pages'],
  };
  if (Buffer.byteLength(JSON.stringify(normalized), 'utf8') > 86000) throw new BadRequestException('Toplam içerik sınırını aştınız. Metni veya logoyu küçültün.');
  return normalized;
}

interface ContentRow extends Record<string, unknown> {
  revision: number;
  draft: SiteContent;
  published: SiteContent | null;
  published_revision: number | null;
  published_at: string | Date | null;
}

@Injectable()
export class SiteContentService {
  private initialized?: Promise<unknown>;
  constructor(private readonly dbService: DatabaseService) {}
  private async table() {
    this.initialized ??= this.dbService.db.execute(sql`
      CREATE TABLE IF NOT EXISTS marketplace_site_content (
        id smallint PRIMARY KEY CHECK (id = 1),
        revision integer NOT NULL,
        draft jsonb NOT NULL,
        published jsonb,
        published_revision integer,
        published_at timestamptz,
        updated_by uuid NOT NULL REFERENCES users(id)
      )`).catch(error => { this.initialized = undefined; throw error; });
    await this.initialized;
  }
  async requireOwner(actor: AuthUser) {
    const result = await this.dbService.db.execute(sql`SELECT u.id FROM users u JOIN user_roles r ON r.user_id=u.id
      WHERE u.id=${actor.id}::uuid AND u.is_active AND NOT u.is_suspended
        AND u.deleted_at IS NULL AND r.role='SUPER_ADMIN' LIMIT 1`);
    if (!result.rows.length) throw new ForbiddenException('Site içeriğini yalnız site yöneticisi değiştirebilir.');
  }
  private async row() {
    await this.table();
    return (await this.dbService.db.execute<ContentRow>(sql`SELECT * FROM marketplace_site_content WHERE id=1`)).rows[0];
  }
  async getPublishedSiteContent(): Promise<PublicSiteContent> {
    const row = await this.row();
    return {
      revision: row?.published_revision ?? 0,
      publishedAt: row?.published_at ? new Date(row.published_at).toISOString() : null,
      content: row?.published ?? DEFAULT_SITE_CONTENT,
    };
  }
  private asEditor(row: ContentRow | undefined): SiteContentEditorState {
    return {
      revision: row?.revision ?? 0, content: row?.draft ?? DEFAULT_SITE_CONTENT,
      published: row?.published_revision === row?.revision && Boolean(row),
      publishedRevision: row?.published_revision ?? null,
      publishedAt: row?.published_at ? new Date(row.published_at).toISOString() : null,
    };
  }
  async editor(actor: AuthUser) {
    await this.requireOwner(actor);
    return this.asEditor(await this.row());
  }
  async save(actor: AuthUser, value: unknown) {
    await this.requireOwner(actor);
    await this.table();
    const body = object(value, ['revision','publish','content']);
    if (!Number.isSafeInteger(body.revision) || (body.revision as number) < 0 || typeof body.publish !== 'boolean') {
      throw new BadRequestException('İçerik sürümü veya işlem geçersiz.');
    }
    const expected = body.revision as number;
    const next = expected + 1;
    const complete = normalize(body.content);
    const data = JSON.stringify(complete);
    // Missing legal content remains visibly unpublished; it must not activate checkout.
    const publish = body.publish === true;
    const result = await this.dbService.db.execute<ContentRow>(sql`
      INSERT INTO marketplace_site_content (id,revision,draft,published,published_revision,published_at,updated_by)
      SELECT 1,${next}::integer,${data}::jsonb,CASE WHEN ${publish}::boolean THEN ${data}::jsonb ELSE NULL END,
              CASE WHEN ${publish}::boolean THEN ${next}::integer ELSE NULL END,CASE WHEN ${publish}::boolean THEN now() ELSE NULL END,${actor.id}::uuid
      WHERE ${expected}::integer=0 OR EXISTS (SELECT 1 FROM marketplace_site_content WHERE id=1)
      ON CONFLICT (id) DO UPDATE SET revision=EXCLUDED.revision,draft=EXCLUDED.draft,
        published=COALESCE(EXCLUDED.published,marketplace_site_content.published),
        published_revision=COALESCE(EXCLUDED.published_revision,marketplace_site_content.published_revision),
        published_at=COALESCE(EXCLUDED.published_at,marketplace_site_content.published_at),
        updated_by=EXCLUDED.updated_by
      WHERE marketplace_site_content.revision=${expected}::integer
      RETURNING *`);
    if (!result.rows.length) throw new ConflictException('Başka bir yönetici bu içeriği değiştirdi. Sayfayı yenileyin.');
    return this.asEditor(result.rows[0]);
  }
}

@Controller('site-content')
class SiteContentController {
  constructor(private readonly content: SiteContentService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  published() { return this.content.getPublishedSiteContent(); }

  @Get('admin')
  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.SUPER_ADMIN)
  @Header('Cache-Control', 'private, no-store')
  admin(@CurrentUser() actor: AuthUser) { return this.content.editor(actor); }

  @Put('admin')
  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.SUPER_ADMIN)
  save(@CurrentUser() actor: AuthUser, @Body() body: unknown) { return this.content.save(actor, body); }
}

@Module({ providers:[SiteContentService], controllers:[SiteContentController], exports:[SiteContentService] })
export class SiteContentModule {}
