import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { UserRole } from '@marketplace/shared';
import { DatabaseService } from '../database/database.service';
import { categories, categoryAttributes } from '../database/schema';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { Roles } from '../common/decorators/roles.decorator';

export class CreateCategoryDto {
  @IsOptional()
  @IsUUID()
  parentId?: string;

  @IsString()
  name!: string;

  @IsString()
  slug!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(['DIGITAL', 'PHYSICAL'])
  categoryType?: 'DIGITAL' | 'PHYSICAL';

  @IsOptional()
  @IsString()
  icon?: string;

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @IsOptional()
  @IsString()
  commissionRate?: string;

  @IsOptional()
  @IsString()
  minPrice?: string;

  @IsOptional()
  @IsString()
  maxPrice?: string;

  @IsOptional()
  @IsArray()
  requiredDocuments?: string[];

  @IsOptional()
  @IsString()
  seoTitle?: string;

  @IsOptional()
  @IsString()
  seoDescription?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsInt()
  sortOrder?: number;
}

export class UpdateCategoryDto extends CreateCategoryDto {}

export class CreateCategoryAttributeDto {
  @IsString()
  fieldKey!: string;

  @IsString()
  label!: string;

  @IsOptional()
  @IsEnum(['TEXT', 'NUMBER', 'SELECT', 'MULTISELECT', 'BOOLEAN', 'LOCATION'])
  fieldType?: 'TEXT' | 'NUMBER' | 'SELECT' | 'MULTISELECT' | 'BOOLEAN' | 'LOCATION';

  @IsOptional()
  @IsArray()
  options?: string[];

  @IsOptional()
  @IsBoolean()
  isRequired?: boolean;

  @IsOptional()
  @IsBoolean()
  isFilterable?: boolean;

  @IsOptional()
  @IsInt()
  sortOrder?: number;
}

type CategoryNode = typeof categories.$inferSelect & { children: CategoryNode[] };

@Injectable()
export class CategoriesService {
  constructor(private readonly dbService: DatabaseService) {}

  async listTree(includeInactive = false) {
    const rows = await this.dbService.db
      .select()
      .from(categories)
      .orderBy(asc(categories.sortOrder), asc(categories.name));

    const filtered = includeInactive ? rows : rows.filter((c) => c.isActive);
    const map = new Map<string, CategoryNode>();
    const roots: CategoryNode[] = [];

    for (const row of filtered) {
      map.set(row.id, { ...row, children: [] });
    }
    for (const node of map.values()) {
      if (node.parentId && map.has(node.parentId)) {
        map.get(node.parentId)!.children.push(node);
      } else {
        roots.push(node);
      }
    }
    return roots;
  }

  async getBySlug(slug: string) {
    const [cat] = await this.dbService.db
      .select()
      .from(categories)
      .where(eq(categories.slug, slug))
      .limit(1);
    if (!cat) throw new NotFoundException('Kategori bulunamadi.');

    const attributes = await this.dbService.db
      .select()
      .from(categoryAttributes)
      .where(eq(categoryAttributes.categoryId, cat.id))
      .orderBy(asc(categoryAttributes.sortOrder));

    return { ...cat, attributes };
  }

  async create(dto: CreateCategoryDto) {
    const slug = dto.slug.trim().toLowerCase();
    const existing = await this.dbService.db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.slug, slug))
      .limit(1);
    if (existing.length > 0) {
      throw new ConflictException('Bu slug ile baska bir kategori mevcut.');
    }

    const [created] = await this.dbService.db
      .insert(categories)
      .values({
        parentId: dto.parentId || null,
        name: dto.name.trim(),
        slug,
        description: dto.description || null,
        categoryType: dto.categoryType || 'DIGITAL',
        icon: dto.icon || null,
        imageUrl: dto.imageUrl || null,
        commissionRate: dto.commissionRate || '15.00',
        minPrice: dto.minPrice || null,
        maxPrice: dto.maxPrice || null,
        requiredDocuments: dto.requiredDocuments || [],
        seoTitle: dto.seoTitle || null,
        seoDescription: dto.seoDescription || null,
        isActive: dto.isActive ?? true,
        sortOrder: dto.sortOrder ?? 0,
      })
      .returning();

    return created;
  }

  async update(id: string, dto: Partial<UpdateCategoryDto>) {
    const [updated] = await this.dbService.db
      .update(categories)
      .set({
        ...dto,
        updatedAt: new Date(),
      })
      .where(eq(categories.id, id))
      .returning();
    if (!updated) throw new NotFoundException('Kategori bulunamadi.');
    return updated;
  }

  async addAttribute(categoryId: string, dto: CreateCategoryAttributeDto) {
    const [cat] = await this.dbService.db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.id, categoryId))
      .limit(1);
    if (!cat) throw new NotFoundException('Kategori bulunamadi.');

    const [created] = await this.dbService.db
      .insert(categoryAttributes)
      .values({
        categoryId,
        fieldKey: dto.fieldKey.trim(),
        label: dto.label.trim(),
        fieldType: dto.fieldType || 'TEXT',
        options: dto.options || [],
        isRequired: dto.isRequired ?? false,
        isFilterable: dto.isFilterable ?? true,
        sortOrder: dto.sortOrder ?? 0,
      })
      .returning();
    return created;
  }

  async remove(id: string) {
    const [deleted] = await this.dbService.db
      .delete(categories)
      .where(eq(categories.id, id))
      .returning();
    if (!deleted) throw new NotFoundException('Kategori bulunamadi.');
    return { deleted: true, id };
  }
}

@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  list(@Query('includeInactive') includeInactive?: string) {
    return this.categoriesService.listTree(includeInactive === 'true');
  }

  @Get(':slug')
  getBySlug(@Param('slug') slug: string) {
    return this.categoriesService.getBySlug(slug);
  }

  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.MODERATOR)
  @Post()
  create(@Body() dto: CreateCategoryDto) {
    return this.categoriesService.create(dto);
  }

  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.MODERATOR)
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: Partial<UpdateCategoryDto>) {
    return this.categoriesService.update(id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.MODERATOR)
  @Post(':id/attributes')
  addAttribute(@Param('id') id: string, @Body() dto: CreateCategoryAttributeDto) {
    return this.categoriesService.addAttribute(id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.SUPER_ADMIN)
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.categoriesService.remove(id);
  }
}

@Module({
  controllers: [CategoriesController],
  providers: [CategoriesService],
  exports: [CategoriesService],
})
export class CategoriesModule {}
