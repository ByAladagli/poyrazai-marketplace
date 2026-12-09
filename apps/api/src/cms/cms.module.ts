import { Body, Controller, Get, Injectable, Module, NotFoundException, Param, Post, UseGuards } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { IsString } from 'class-validator';
import { UserRole } from '@marketplace/shared';
import { DatabaseService } from '../database/database.service';
import { blogPosts, categories } from '../database/schema';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { Roles } from '../common/decorators/roles.decorator';

export class CreateBlogPostDto {
  @IsString()
  title!: string;

  @IsString()
  summary!: string;

  @IsString()
  content!: string;
}

export class ParseIntentDto {
  @IsString()
  prompt!: string;
}

const CITY_LIST = ['İstanbul', 'Ankara', 'İzmir', 'Bursa', 'Antalya', 'Mardin', 'Midyat', 'Adana', 'Konya', 'Gaziantep'];

@Injectable()
export class CmsService {
  constructor(private readonly dbService: DatabaseService) {}

  async listPosts() {
    return this.dbService.db
      .select()
      .from(blogPosts)
      .where(eq(blogPosts.isPublished, true))
      .orderBy(desc(blogPosts.createdAt));
  }

  async getPostBySlug(slug: string) {
    const [post] = await this.dbService.db
      .select()
      .from(blogPosts)
      .where(eq(blogPosts.slug, slug))
      .limit(1);
    if (!post) throw new NotFoundException('Blog yazisi bulunamadi.');
    return post;
  }

  async createPost(dto: CreateBlogPostDto) {
    const slug = `${dto.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
    const [created] = await this.dbService.db
      .insert(blogPosts)
      .values({
        title: dto.title.trim(),
        slug,
        summary: dto.summary,
        content: dto.content,
      })
      .returning();
    return created;
  }

  // AI Destekli Tek Cümleden İş / Talep Çözümleyici
  async parseIntent(prompt: string) {
    const lower = prompt.toLowerCase();
    const allCats = await this.dbService.db.select().from(categories);

    let matchedCategory = allCats[0] || null;
    for (const c of allCats) {
      const keywords = c.name.toLowerCase().split(/\s+/);
      if (keywords.some((k) => k.length > 2 && lower.includes(k))) {
        matchedCategory = c;
        break;
      }
    }

    if (lower.includes('logo') || lower.includes('afiş') || lower.includes('tasarım')) {
      matchedCategory = allCats.find((c) => c.slug.includes('grafik')) || matchedCategory;
    } else if (lower.includes('site') || lower.includes('uygulama') || lower.includes('yazılım') || lower.includes('web')) {
      matchedCategory = allCats.find((c) => c.slug.includes('yazilim')) || matchedCategory;
    } else if (lower.includes('klima') || lower.includes('tesisat') || lower.includes('kombi')) {
      matchedCategory = allCats.find((c) => c.slug.includes('klima') || c.slug.includes('ev')) || matchedCategory;
    }

    const detectedCity = CITY_LIST.find((city) => lower.includes(city.toLowerCase())) || null;
    const isPhysical = matchedCategory?.categoryType === 'PHYSICAL' || Boolean(detectedCity);

    return {
      recommendedModel: isPhysical ? 'SERVICE_REQUEST' : 'PROJECT_PROPOSAL',
      categoryId: matchedCategory?.id || null,
      categoryName: matchedCategory?.name || 'Genel',
      detectedCity,
      suggestedTitle: prompt.trim().slice(0, 100),
      suggestedBudgetMin: isPhysical ? '1500' : '5000',
      suggestedBudgetMax: isPhysical ? '5000' : '20000',
    };
  }
}

@Controller()
export class CmsController {
  constructor(private readonly cmsService: CmsService) {}

  @Get('blog')
  listBlog() {
    return this.cmsService.listPosts();
  }

  @Get('blog/:slug')
  getBlogBySlug(@Param('slug') slug: string) {
    return this.cmsService.getPostBySlug(slug);
  }

  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.MODERATOR)
  @Post('blog')
  createBlog(@Body() dto: CreateBlogPostDto) {
    return this.cmsService.createPost(dto);
  }

  @Post('ai/parse-intent')
  parseIntent(@Body() dto: ParseIntentDto) {
    return this.cmsService.parseIntent(dto.prompt);
  }
}

@Module({
  controllers: [CmsController],
  providers: [CmsService],
  exports: [CmsService],
})
export class CmsModule {}
