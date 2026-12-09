import 'dotenv/config';
import * as bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { UserRole, WorkMode } from '@marketplace/shared';
import { DatabaseService } from './database.service';
import {
  blogPosts,
  categories,
  categoryAttributes,
  plans,
  profiles,
  projects,
  servicePackages,
  services,
  subscriptions,
  userRoles,
  users,
} from './schema';

async function ensureUser(
  db: DatabaseService['db'],
  params: {
    email: string;
    username: string;
    firstName: string;
    lastName: string;
    password: string;
    roles: UserRole[];
    profile: {
      displayName: string;
      headline?: string;
      bio?: string;
      city?: string;
      workMode?: WorkMode;
      experienceYears?: number;
      freelancerLevel?: 'NEW_MEMBER' | 'EXPERIENCED' | 'PROFESSIONAL' | 'EXPERT_PLUS' | 'ELITE';
      completedJobsCount?: number;
      averageRating?: string;
      reviewCount?: number;
      skills?: string[];
    };
  },
) {
  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, params.email)).limit(1);
  if (existing.length > 0) return existing[0].id;

  const [created] = await db
    .insert(users)
    .values({
      email: params.email,
      username: params.username,
      firstName: params.firstName,
      lastName: params.lastName,
      passwordHash: await bcrypt.hash(params.password, 10),
      isEmailVerified: true,
      isIdentityVerified: true,
    })
    .returning();

  await db.insert(userRoles).values(params.roles.map((role) => ({ userId: created.id, role })));
  await db.insert(profiles).values({
    userId: created.id,
    displayName: params.profile.displayName,
    headline: params.profile.headline || null,
    bio: params.profile.bio || null,
    city: params.profile.city || 'İstanbul',
    workMode: params.profile.workMode || WorkMode.REMOTE,
    experienceYears: params.profile.experienceYears || 0,
    freelancerLevel: params.profile.freelancerLevel || 'NEW_MEMBER',
    completedJobsCount: params.profile.completedJobsCount || 0,
    averageRating: params.profile.averageRating || '0.00',
    reviewCount: params.profile.reviewCount || 0,
    skills: params.profile.skills || [],
  });

  return created.id;
}

async function seed() {
  const dbService = new DatabaseService();
  await dbService.connect();
  const db = dbService.db;

  // 1. Kullanıcılar
  await ensureUser(db, {
    email: 'admin@poyrazai.com',
    username: 'poyraz_admin',
    firstName: 'PoyrazAI',
    lastName: 'Yönetim',
    password: 'PoyrazAdmin2026!',
    roles: [UserRole.SUPER_ADMIN],
    profile: { displayName: 'PoyrazAI Yönetim' },
  });

  const emreId = await ensureUser(db, {
    email: 'emre@poyrazai.com',
    username: 'emre_tasarim',
    firstName: 'Emre',
    lastName: 'Kaya',
    password: 'Freelancer123!',
    roles: [UserRole.FREELANCER, UserRole.CUSTOMER],
    profile: {
      displayName: 'Emre Kaya',
      headline: 'Marka Kimliği, UI/UX & Next.js Mimarı',
      bio: '8 yıllık ajans ve freelance deneyimi ile kurumsal kimlik ve modern web arayüzleri tasarlıyorum.',
      city: 'İstanbul',
      workMode: WorkMode.HYBRID,
      experienceYears: 8,
      freelancerLevel: 'ELITE',
      completedJobsCount: 47,
      averageRating: '4.95',
      reviewCount: 42,
      skills: ['Logo Tasarımı', 'Figma', 'Next.js', 'Tailwind CSS'],
    },
  });

  const elifId = await ensureUser(db, {
    email: 'elif@poyrazai.com',
    username: 'elif_yazilim',
    firstName: 'Elif',
    lastName: 'Demir',
    password: 'Freelancer123!',
    roles: [UserRole.FREELANCER, UserRole.COMPANY],
    profile: {
      displayName: 'Elif Demir • PoyrazTech',
      headline: 'Yapay Zekâ Ajanları, Otomasyon & Full-Stack Geliştirme',
      bio: 'İşletmeler için özel LLM chatbot, n8n otomasyonları ve yüksek ölçekli API sistemleri geliştiriyoruz.',
      city: 'Ankara',
      workMode: WorkMode.REMOTE,
      experienceYears: 6,
      freelancerLevel: 'EXPERT_PLUS',
      completedJobsCount: 31,
      averageRating: '4.92',
      reviewCount: 28,
      skills: ['Python', 'OpenAI API', 'NestJS', 'PostgreSQL', 'Otomasyon'],
    },
  });

  const muratId = await ensureUser(db, {
    email: 'murat@poyrazai.com',
    username: 'murat_iklimlendirme',
    firstName: 'Murat',
    lastName: 'Yılmaz',
    password: 'Freelancer123!',
    roles: [UserRole.FREELANCER],
    profile: {
      displayName: 'Murat Yılmaz Teknik Servis',
      headline: 'Yetkili Klima Montajı, Bakım ve Kombi Tesisat Uzmanı',
      bio: '12 yıllık saha tecrübesiyle garantili montaj, bakım ve arıza tespiti.',
      city: 'İstanbul',
      workMode: WorkMode.ONSITE,
      experienceYears: 12,
      freelancerLevel: 'PROFESSIONAL',
      completedJobsCount: 64,
      averageRating: '4.88',
      reviewCount: 53,
      skills: ['Klima Montajı', 'Kombi Bakımı', 'VRF Sistemleri'],
    },
  });

  const customerId = await ensureUser(db, {
    email: 'musteri@poyrazai.com',
    username: 'ahmet_girisim',
    firstName: 'Ahmet',
    lastName: 'Öztürk',
    password: 'Customer123!',
    roles: [UserRole.CUSTOMER],
    profile: { displayName: 'Ahmet Öztürk', city: 'İstanbul' },
  });

  // 2. Kategoriler (10 Dijital + 10 Fiziksel Ana Kategori ve 85+ Alt Kategori)
  const categoryTree: {
    name: string;
    slug: string;
    type: 'DIGITAL' | 'PHYSICAL';
    rate: string;
    icon: string;
    children: { name: string; slug: string }[];
  }[] = [
    {
      name: 'Yazılım ve Teknoloji',
      slug: 'yazilim-teknoloji',
      type: 'DIGITAL',
      rate: '15.00',
      icon: 'Code2',
      children: [
        { name: 'Web Geliştirme (Next.js / React)', slug: 'web-gelistirme' },
        { name: 'Mobil Uygulama (iOS / Android)', slug: 'mobil-uygulama' },
        { name: 'E-Ticaret & Pazaryeri Kurulumu', slug: 'e-ticaret-kurulumu' },
        { name: 'API & Backend Geliştirme', slug: 'api-backend' },
        { name: 'Veritabanı & Performans Optimizasyonu', slug: 'veritabani-optimizasyon' },
        { name: 'WordPress & CMS Çözümleri', slug: 'wordpress-cms' },
      ],
    },
    {
      name: 'Yapay Zekâ ve Otomasyon',
      slug: 'yapay-zeka',
      type: 'DIGITAL',
      rate: '15.00',
      icon: 'Sparkles',
      children: [
        { name: 'AI Chatbot & Müşteri Asistanı', slug: 'ai-chatbot' },
        { name: 'AI Ajanları & İş Akışı Otomasyonu', slug: 'ai-ajanlari-otomasyon' },
        { name: 'AI Görsel & Ürün Fotoğrafçılığı', slug: 'ai-gorsel-uretimi' },
        { name: 'AI Video & Ses Klonlama', slug: 'ai-video-uretimi' },
      ],
    },
    {
      name: 'Grafik ve Tasarım',
      slug: 'grafik-tasarim',
      type: 'DIGITAL',
      rate: '15.00',
      icon: 'Palette',
      children: [
        { name: 'Logo & Kurumsal Kimlik', slug: 'logo-kurumsal-kimlik' },
        { name: 'UI/UX Web & Mobil Tasarım', slug: 'ui-ux-tasarim' },
        { name: 'Afiş, Banner & Sosyal Medya Görselleri', slug: 'afis-banner-tasarim' },
        { name: 'Ambalaj & Kutu Tasarımı', slug: 'ambalaj-tasarimi' },
      ],
    },
    {
      name: 'Video ve Animasyon',
      slug: 'video-animasyon',
      type: 'DIGITAL',
      rate: '15.00',
      icon: 'Video',
      children: [
        { name: 'Video Montaj & Kurgu', slug: 'video-montaj' },
        { name: 'Reels / Shorts / TikTok Kurgu', slug: 'kisa-video-kurgu' },
        { name: '2D & 3D Animasyon', slug: '2d-3d-animasyon' },
        { name: 'Tanıtım & Reklam Filmi', slug: 'reklam-filmi' },
      ],
    },
    {
      name: 'Dijital Pazarlama & SEO',
      slug: 'dijital-pazarlama',
      type: 'DIGITAL',
      rate: '15.00',
      icon: 'TrendingUp',
      children: [
        { name: 'Teknik & İçerik SEO', slug: 'seo-danismanligi' },
        { name: 'Google Ads Yönetimi', slug: 'google-ads' },
        { name: 'Meta (Instagram/Facebook) Reklamları', slug: 'meta-ads' },
        { name: 'Sosyal Medya Yönetimi', slug: 'sosyal-medya-yonetimi' },
      ],
    },
    {
      name: 'Yazı ve Çeviri',
      slug: 'yazi-ceviri',
      type: 'DIGITAL',
      rate: '15.00',
      icon: 'FileText',
      children: [
        { name: 'SEO Blog & Makale Yazarlığı', slug: 'blog-makale-yazarligi' },
        { name: 'Ürün Açıklaması & E-Ticaret Metni', slug: 'urun-aciklamasi' },
        { name: 'İngilizce / Almanca / Arapça Çeviri', slug: 'profesyonel-ceviri' },
        { name: 'Reklam & Satış Metni Yazarlığı', slug: 'metin-yazarligi' },
      ],
    },
    {
      name: 'Ses ve Müzik',
      slug: 'ses-muzik',
      type: 'DIGITAL',
      rate: '15.00',
      icon: 'Mic',
      children: [
        { name: 'Profesyonel Seslendirme & Dublaj', slug: 'seslendirme-dublaj' },
        { name: 'Podcast Kurgu & Mastering', slug: 'podcast-produksiyon' },
        { name: 'Reklam Müziği & Jingle', slug: 'muzik-produksiyonu' },
      ],
    },
    {
      name: 'İş ve Danışmanlık',
      slug: 'is-danismanlik',
      type: 'DIGITAL',
      rate: '15.00',
      icon: 'Briefcase',
      children: [
        { name: 'İş Planı & Yatırımcı Sunumu', slug: 'is-plani-sunum' },
        { name: 'E-Ticaret & Marka Danışmanlığı', slug: 'marka-danismanligi' },
        { name: 'Pazar & Rakip Araştırması', slug: 'pazar-arastirmasi' },
      ],
    },
    {
      name: 'Veri ve Analiz',
      slug: 'veri-analiz',
      type: 'DIGITAL',
      rate: '15.00',
      icon: 'BarChart3',
      children: [
        { name: 'İleri Excel & Makro / VBA', slug: 'excel-makro' },
        { name: 'Power BI / Looker Dashboard', slug: 'bi-raporlama' },
        { name: 'Veri Kazıma & Temizleme', slug: 'veri-isleme' },
      ],
    },
    {
      name: 'Eğitim ve Özel Ders',
      slug: 'egitim-ozel-ders',
      type: 'DIGITAL',
      rate: '15.00',
      icon: 'GraduationCap',
      children: [
        { name: 'Yazılım & Kodlama Eğitimi', slug: 'yazilim-egitimi' },
        { name: 'Yabancı Dil Özel Ders', slug: 'yabanci-dil-dersi' },
        { name: 'Matematik & Sınav Hazırlık', slug: 'matematik-ozel-ders' },
        { name: 'Müzik & Enstrüman Dersi', slug: 'muzik-dersi' },
      ],
    },
    {
      name: 'Ev ve Yaşam',
      slug: 'ev-ve-yasam',
      type: 'PHYSICAL',
      rate: '12.00',
      icon: 'Home',
      children: [
        { name: 'Ev & Ofis Temizliği', slug: 'ev-ofis-temizligi' },
        { name: 'Boya Badana & Alçıpan', slug: 'boya-badana' },
        { name: 'Komple Tadilat & Dekorasyon', slug: 'tadilat-dekorasyon' },
        { name: 'Mobilya Montaj & Marangoz', slug: 'mobilya-montaj' },
      ],
    },
    {
      name: 'Klima ve Tesisat',
      slug: 'klima-tesisat',
      type: 'PHYSICAL',
      rate: '12.00',
      icon: 'Wrench',
      children: [
        { name: 'Klima Montajı & Söküm', slug: 'klima-montaji' },
        { name: 'Klima Bakım & Gaz Dolumu', slug: 'klima-bakim' },
        { name: 'Su Tesisatı & Kaçak Tespiti', slug: 'su-tesisati' },
        { name: 'Kombi Bakım & Doğalgaz Tesisatı', slug: 'kombi-dogalgaz' },
      ],
    },
    {
      name: 'Elektrik ve Aydınlatma',
      slug: 'elektrik',
      type: 'PHYSICAL',
      rate: '12.00',
      icon: 'Zap',
      children: [
        { name: 'Elektrik Arıza & Sigorta', slug: 'elektrik-ariza' },
        { name: 'Avize & Aydınlatma Montajı', slug: 'aydinlatma-montaj' },
        { name: 'Güvenlik Kamerası & Alarm', slug: 'guvenlik-kamerasi' },
      ],
    },
    {
      name: 'Nakliye ve Taşıma',
      slug: 'nakliye',
      type: 'PHYSICAL',
      rate: '12.00',
      icon: 'Truck',
      children: [
        { name: 'Şehir İçi Evden Eve Nakliyat', slug: 'ev-tasima' },
        { name: 'Şehirler Arası Nakliye', slug: 'sehirler-arasi-nakliye' },
        { name: 'Parça Eşya & Kurye Taşıma', slug: 'parca-esya-tasima' },
      ],
    },
    {
      name: 'Araç Hizmetleri',
      slug: 'arac-hizmetleri',
      type: 'PHYSICAL',
      rate: '12.00',
      icon: 'Car',
      children: [
        { name: 'Oto Bakım & Periyodik Servis', slug: 'oto-bakim' },
        { name: 'Detaylı Oto Yıkama & Pasta Cila', slug: 'oto-detay-yikama' },
        { name: 'Oto Ekspertiz & Yol Yardım', slug: 'oto-ekspertiz' },
      ],
    },
    {
      name: 'Organizasyon ve Etkinlik',
      slug: 'organizasyon',
      type: 'PHYSICAL',
      rate: '12.00',
      icon: 'PartyPopper',
      children: [
        { name: 'Düğün & Nişan Organizasyonu', slug: 'dugun-nisan-organizasyon' },
        { name: 'Doğum Günü & Parti Süsleme', slug: 'dogum-gunu-organizasyon' },
        { name: 'Catering & İkram Hizmetleri', slug: 'catering-ikram' },
      ],
    },
    {
      name: 'Fotoğrafçılık',
      slug: 'fotografcilik',
      type: 'PHYSICAL',
      rate: '12.00',
      icon: 'Camera',
      children: [
        { name: 'Ürün & E-Ticaret Çekimi', slug: 'urun-fotografciligi' },
        { name: 'Düğün & Dış Çekim', slug: 'dugun-fotografciligi' },
        { name: 'Kurumsal & Etkinlik Çekimi', slug: 'etkinlik-fotografciligi' },
      ],
    },
    {
      name: 'Güzellik ve Bakım',
      slug: 'guzellik-bakim',
      type: 'PHYSICAL',
      rate: '12.00',
      icon: 'Scissors',
      children: [
        { name: 'Evde Saç & Makyaj Hizmeti', slug: 'sac-makyaj' },
        { name: 'Gelin Başı & Özel Gün Bakımı', slug: 'gelin-basi' },
        { name: 'Kişisel Bakım & Masaj', slug: 'kisisel-bakim' },
      ],
    },
    {
      name: 'Bahçe ve Peyzaj',
      slug: 'bahce-peyzaj',
      type: 'PHYSICAL',
      rate: '12.00',
      icon: 'Trees',
      children: [
        { name: 'Bahçe Bakımı & Çim Biçme', slug: 'bahce-bakimi' },
        { name: 'Peyzaj Tasarımı & Sulama', slug: 'peyzaj-sulama' },
        { name: 'Ağaç Budama & İlaçlama', slug: 'agac-budama' },
      ],
    },
    {
      name: 'Tamir ve Teknik Servis',
      slug: 'tamir-teknik-servis',
      type: 'PHYSICAL',
      rate: '12.00',
      icon: 'Hammer',
      children: [
        { name: 'Beyaz Eşya Tamiri', slug: 'beyaz-esya-tamiri' },
        { name: 'Bilgisayar & Telefon Tamiri', slug: 'bilgisayar-telefon-tamiri' },
        { name: 'Çilingir & Kapı Kilidi', slug: 'cilingir-hizmeti' },
      ],
    },
  ];

  const catIds: Record<string, string> = {};
  for (let i = 0; i < categoryTree.length; i++) {
    const parent = categoryTree[i];
    const [existingParent] = await db.select().from(categories).where(eq(categories.slug, parent.slug)).limit(1);
    let parentId = existingParent?.id;
    if (!parentId) {
      const [inserted] = await db
        .insert(categories)
        .values({
          name: parent.name,
          slug: parent.slug,
          categoryType: parent.type,
          commissionRate: parent.rate,
          icon: parent.icon,
          sortOrder: i + 1,
        })
        .returning();
      parentId = inserted.id;
    }
    catIds[parent.slug] = parentId;

    for (let j = 0; j < parent.children.length; j++) {
      const child = parent.children[j];
      const [existingChild] = await db.select().from(categories).where(eq(categories.slug, child.slug)).limit(1);
      let childId = existingChild?.id;
      if (!childId) {
        const [insertedChild] = await db
          .insert(categories)
          .values({
            parentId,
            name: child.name,
            slug: child.slug,
            categoryType: parent.type,
            commissionRate: parent.rate,
            sortOrder: j + 1,
          })
          .returning();
        childId = insertedChild.id;
      }
      catIds[child.slug] = childId;
    }
  }

  // Kategoriye Özel Dinamik Form & Filtre Soruları
  const sampleAttrs = [
    { slug: 'klima-tesisat', fieldKey: 'btu_capacity', label: 'Klima Kapasitesi (BTU)', fieldType: 'SELECT' as const, options: ['9000 BTU', '12000 BTU', '18000 BTU', '24000 BTU'], isRequired: true },
    { slug: 'klima-tesisat', fieldKey: 'mount_type', label: 'Montaj Türü', fieldType: 'SELECT' as const, options: ['Standart Duvar', 'Bakır Boru Uzatmalı', 'Söküm + Montaj'], isRequired: true },
    { slug: 'grafik-tasarim', fieldKey: 'file_formats', label: 'Teslim Edilecek Formatlar', fieldType: 'MULTISELECT' as const, options: ['SVG', 'AI', 'PDF', 'PNG'], isRequired: true },
    { slug: 'yazilim-teknoloji', fieldKey: 'hosting_ready', label: 'Domain ve Sunucu Hazır mı?', fieldType: 'BOOLEAN' as const, options: [], isRequired: false },
    { slug: 'nakliye', fieldKey: 'room_count', label: 'Ev Büyüklüğü (Oda Sayısı)', fieldType: 'SELECT' as const, options: ['1+1', '2+1', '3+1', '4+1 ve üzeri'], isRequired: true },
  ];
  for (const attr of sampleAttrs) {
    const cid = catIds[attr.slug];
    if (!cid) continue;
    const existingAttr = await db
      .select({ id: categoryAttributes.id })
      .from(categoryAttributes)
      .where(eq(categoryAttributes.categoryId, cid))
      .limit(1);
    if (existingAttr.length === 0) {
      await db.insert(categoryAttributes).values({
        categoryId: cid,
        fieldKey: attr.fieldKey,
        label: attr.label,
        fieldType: attr.fieldType,
        options: attr.options,
        isRequired: attr.isRequired,
      });
    }
  }

  // 3. Örnek Aktif Hizmet İlanları
  const sampleServices = [
    {
      providerId: emreId,
      categorySlug: 'grafik-tasarim',
      title: 'Kurumsal Logo ve Marka Kimliği Tasarımı',
      slug: 'kurumsal-logo-ve-marka-kimligi',
      description: 'Modern, akılda kalıcı ve vektörel kurumsal logo + marka rehberi. Tüm baskı ve dijital formatlarda teslim.',
      workMode: WorkMode.REMOTE,
      city: null,
      orderCount: 24,
      rating: '4.95',
      packages: [
        { tier: 'BASIC' as const, title: 'Başlangıç Paketi', description: '2 özgün logo konsepti, PNG/SVG teslim', price: '2000.00', deliveryDays: 3, revisionLimit: 2, features: ['2 Konsept', 'Vektörel Kaynak Dosya'] },
        { tier: 'STANDARD' as const, title: 'Standart Kurumsal', description: '4 konsept + kartvizit + sosyal medya kiti', price: '4500.00', deliveryDays: 5, revisionLimit: 4, features: ['4 Konsept', 'Kurumsal Kimlik', 'Sosyal Medya Kiti'] },
        { tier: 'PREMIUM' as const, title: 'Tam Marka Paketi', description: 'Sınırsız konsept + kapsamlı marka kitabı', price: '8500.00', deliveryDays: 7, revisionLimit: 6, features: ['Brandbook', 'Tüm Kaynak Dosyalar', 'Öncelikli Destek'] },
      ],
    },
    {
      providerId: elifId,
      categorySlug: 'yapay-zeka',
      title: 'İşletmenize Özel WhatsApp & Web AI Müşteri Asistanı',
      slug: 'ozel-whatsapp-web-ai-musteri-asistani',
      description: 'Dokümanlarınızı ve ürün kataloğunuzu öğrenen, 7/24 randevu ve sipariş yanıtlayan yapay zekâ destekli chatbot kurulumu.',
      workMode: WorkMode.REMOTE,
      city: null,
      orderCount: 19,
      rating: '4.92',
      packages: [
        { tier: 'BASIC' as const, title: 'Web Widget AI', description: 'Sitenize entegre bilgi bankalı AI asistan', price: '6500.00', deliveryDays: 4, revisionLimit: 2, features: ['RAG Bilgi Bankası', 'Web Entegrasyonu'] },
        { tier: 'STANDARD' as const, title: 'WhatsApp + CRM AI', description: 'WhatsApp Business API + randevu/CRM aktarımı', price: '12500.00', deliveryDays: 7, revisionLimit: 3, features: ['WhatsApp API', 'CRM Webhook', 'Panel'] },
      ],
    },
    {
      providerId: elifId,
      categorySlug: 'yazilim-teknoloji',
      title: 'Next.js & NestJS ile Hızlı Kurumsal Web Platformu',
      slug: 'nextjs-kurumsal-web-platformu',
      description: 'SEO uyumlu, yüksek performanslı, yönetim panelli modern web sitesi veya SaaS MVP geliştirme.',
      workMode: WorkMode.REMOTE,
      city: null,
      orderCount: 15,
      rating: '4.90',
      packages: [
        { tier: 'BASIC' as const, title: 'Landing Page', description: 'Hızlı, mobil uyumlu kurumsal tanıtım sitesi', price: '9000.00', deliveryDays: 5, revisionLimit: 2, features: ['SEO Altyapısı', 'Mobil Uyum'] },
        { tier: 'PREMIUM' as const, title: 'Full-Stack Portal', description: 'Veritabanı, üyelik ve admin panelli özel portal', price: '28000.00', deliveryDays: 14, revisionLimit: 4, features: ['Admin Paneli', 'PostgreSQL', 'API'] },
      ],
    },
    {
      providerId: muratId,
      categorySlug: 'klima-tesisat',
      title: 'Garantili Split Klima Montajı, Vakumlama ve Bakım',
      slug: 'garantili-split-klima-montaji-bakim',
      description: '9000–24000 BTU tüm marka klimalar için vakumlu profesyonel montaj, gaz kontrolü ve 1 yıl işçilik garantisi.',
      workMode: WorkMode.ONSITE,
      city: 'İstanbul',
      orderCount: 52,
      rating: '4.88',
      packages: [
        { tier: 'BASIC' as const, title: 'Standart Montaj', description: 'İç-dış ünite montajı ve vakumlama', price: '2200.00', deliveryDays: 1, revisionLimit: 1, features: ['Vakumlama', '1 Yıl Garanti'] },
        { tier: 'STANDARD' as const, title: 'Bakır Boru Dahil Montaj', description: '5 metre bakır boru seti dahil tam montaj', price: '3800.00', deliveryDays: 1, revisionLimit: 1, features: ['5m Bakır Boru', 'Gaz Kontrolü'] },
      ],
    },
    {
      providerId: emreId,
      categorySlug: 'dijital-pazarlama',
      title: 'Google Ads & Teknik SEO Büyüme Paketi',
      slug: 'google-ads-ve-teknik-seo-paketi',
      description: 'Arama motorlarında ilk sayfa sıralaması ve dönüşüm odaklı Google/Meta reklam yönetimi.',
      workMode: WorkMode.REMOTE,
      city: null,
      orderCount: 11,
      rating: '4.85',
      packages: [
        { tier: 'BASIC' as const, title: 'SEO Denetimi & Optimizasyon', description: 'Teknik SEO raporu ve sayfa içi iyileştirmeler', price: '3500.00', deliveryDays: 4, revisionLimit: 2, features: ['Core Web Vitals', 'Schema.org'] },
      ],
    },
  ];

  for (const s of sampleServices) {
    const exists = await db.select({ id: services.id }).from(services).where(eq(services.slug, s.slug)).limit(1);
    if (exists.length === 0) {
      const [srv] = await db
        .insert(services)
        .values({
          providerId: s.providerId,
          categoryId: catIds[s.categorySlug],
          title: s.title,
          slug: s.slug,
          description: s.description,
          workMode: s.workMode,
          city: s.city,
          status: 'ACTIVE',
          orderCount: s.orderCount,
          averageRating: s.rating,
        })
        .returning();

      await db.insert(servicePackages).values(
        s.packages.map((p) => ({
          serviceId: srv.id,
          tier: p.tier,
          title: p.title,
          description: p.description,
          price: p.price,
          deliveryDays: p.deliveryDays,
          revisionLimit: p.revisionLimit,
          features: p.features,
        })),
      );
    }
  }

  // 4. Örnek Açık Projeler
  const sampleProjects = [
    {
      title: 'E-Ticaret Mağazası için Özel ERP & Kargo Entegrasyonu',
      slug: 'e-ticaret-erp-kargo-entegrasyonu',
      categorySlug: 'yazilim-teknoloji',
      description: 'Mevcut mağazamızın stok ve fatura süreçlerini otomatikleştirecek REST API entegrasyonu arıyoruz.',
      min: '15000.00',
      max: '30000.00',
    },
    {
      title: 'Yeni Kozmetik Markamız İçin Ambalaj ve Logo Tasarımı',
      slug: 'kozmetik-marka-ambalaj-logo-tasarimi',
      categorySlug: 'grafik-tasarim',
      description: 'Minimalist ve lüks segmentte konumlanacak 5 ürünlük kutu/etiket ve logo tasarımı.',
      min: '8000.00',
      max: '15000.00',
    },
  ];

  for (const p of sampleProjects) {
    const exists = await db.select({ id: projects.id }).from(projects).where(eq(projects.slug, p.slug)).limit(1);
    if (exists.length === 0) {
      await db.insert(projects).values({
        customerId,
        categoryId: catIds[p.categorySlug],
        title: p.title,
        slug: p.slug,
        description: p.description,
        budgetMin: p.min,
        budgetMax: p.max,
        status: 'OPEN',
      });
    }
  }

  // 5. Örnek Blog Yazıları
  const sampleBlogs = [
    {
      title: 'Escrow Korumalı Ödeme Sistemi Müşteri ve Uzmanı Nasıl Korur?',
      slug: 'escrow-korumali-odeme-sistemi-nedir',
      summary: 'PoyrazAI’de sipariş tutarı iş teslim edilip onaylanana kadar güvenli havuzda korunur.',
      content: 'Hizmet alışverişlerinde en büyük endişe olan ön ödeme riski ve teslimat sonrası tahsilat belirsizliği, çift taraflı muhasebe defteri ve escrow mekanizması ile ortadan kalkar. Müşteri ödemeyi yaptığında tutar güvenceye alınır; uzman işi eksiksiz teslim edip müşteri onayladığında hakediş otomatik olarak uzman cüzdanına aktarılır.',
    },
    {
      title: 'Doğru Freelancer veya Yerel Usta Seçerken Dikkat Edilmesi Gereken 5 Kriter',
      slug: 'dogru-freelancer-ve-usta-secimi',
      summary: 'Tamamlanma oranı, yanıt süresi ve doğrulanmış iş geçmişi ile riski sıfıra indirin.',
      content: 'PoyrazAI profil sayfalarında her hizmet verenin tamamlanan iş sayısı, iptal oranı, ortalama puanı ve kimlik doğrulama durumu şeffaf biçimde sunulur. Teklifleri yalnızca fiyata göre değil, teslimat süresi ve portföy kalitesine göre karşılaştırabilirsiniz.',
    },
  ];

  for (const b of sampleBlogs) {
    const exists = await db.select({ id: blogPosts.id }).from(blogPosts).where(eq(blogPosts.slug, b.slug)).limit(1);
    if (exists.length === 0) {
      await db.insert(blogPosts).values(b);
    }
  }

  // 6. Varsayilan Planlar ve Ornek Premium Uzman Abonelikleri (WhatsApp Direkt Iletisim)
  const existingPlans = await db.select().from(plans);
  let proPlanId = existingPlans.find((p) => p.code === 'PRO')?.id;
  if (existingPlans.length === 0) {
    const insertedPlans = await db
      .insert(plans)
      .values([
        { code: 'FREE', name: 'Ücretsiz', monthlyPrice: '0.00', maxServices: 3, monthlyProposalCredits: 10, commissionDiscountRate: '0.00', allowsTeam: false },
        { code: 'PRO', name: 'Pro Uzman', monthlyPrice: '299.00', maxServices: 20, monthlyProposalCredits: 100, commissionDiscountRate: '2.00', allowsTeam: false },
        { code: 'AGENCY', name: 'Ajans & Firma', monthlyPrice: '799.00', maxServices: 100, monthlyProposalCredits: 500, commissionDiscountRate: '5.00', allowsTeam: true },
      ])
      .returning();
    proPlanId = insertedPlans.find((p) => p.code === 'PRO')?.id;
  }

  if (proPlanId) {
    for (const [uid, wa] of [
      [emreId, '+905320001122'],
      [elifId, '+905330003344'],
    ] as const) {
      await db.update(profiles).set({ whatsappNumber: wa }).where(eq(profiles.userId, uid));
      const hasSub = await db.select({ id: subscriptions.id }).from(subscriptions).where(eq(subscriptions.userId, uid)).limit(1);
      if (hasSub.length === 0) {
        await db.insert(subscriptions).values({
          userId: uid,
          planId: proPlanId,
          remainingCredits: 100,
          status: 'ACTIVE',
          renewsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        });
      }
    }
  }

  console.log('[seed] PoyrazAI verileri basariyla yuklendi.');
  await dbService.onModuleDestroy();
}

seed().catch((err) => {
  console.error('[seed] Hata:', err);
  process.exit(1);
});
