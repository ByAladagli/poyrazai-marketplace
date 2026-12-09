export enum UserRole {
  VISITOR = 'VISITOR',
  CUSTOMER = 'CUSTOMER',
  FREELANCER = 'FREELANCER',
  COMPANY = 'COMPANY',
  TEAM_MANAGER = 'TEAM_MANAGER',
  MODERATOR = 'MODERATOR',
  FINANCE_MANAGER = 'FINANCE_MANAGER',
  SUPER_ADMIN = 'SUPER_ADMIN',
}

export enum PurchaseModel {
  SERVICE_PACKAGE = 'SERVICE_PACKAGE', // Fiverr/Bionluk: Hazır hizmet satın alma
  PROJECT_PROPOSAL = 'PROJECT_PROPOSAL', // Upwork: Proje açma ve teklif
  SERVICE_REQUEST = 'SERVICE_REQUEST', // Armut: Hizmet talebi ve eşleştirme
}

export enum OrderStatus {
  CREATED = 'CREATED',
  PAYMENT_PENDING = 'PAYMENT_PENDING',
  PAYMENT_VERIFIED = 'PAYMENT_VERIFIED',
  PROVIDER_NOTIFIED = 'PROVIDER_NOTIFIED',
  REQUIREMENTS_RECEIVED = 'REQUIREMENTS_RECEIVED',
  IN_PROGRESS = 'IN_PROGRESS',
  MILESTONE_DELIVERED = 'MILESTONE_DELIVERED',
  DELIVERED = 'DELIVERED',
  IN_REVIEW = 'IN_REVIEW',
  REVISION_REQUESTED = 'REVISION_REQUESTED',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
  DISPUTED = 'DISPUTED',
  REFUNDED = 'REFUNDED',
}

export enum WorkMode {
  REMOTE = 'REMOTE',
  ONSITE = 'ONSITE',
  HYBRID = 'HYBRID',
}

export enum FreelancerLevel {
  NEW_MEMBER = 'NEW_MEMBER',
  EXPERIENCED = 'EXPERIENCED',
  PROFESSIONAL = 'PROFESSIONAL',
  EXPERT_PLUS = 'EXPERT_PLUS',
  ELITE = 'ELITE',
}

export enum Currency {
  TRY = 'TRY',
  USD = 'USD',
  EUR = 'EUR',
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  timestamp: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
export * from './site-content';
