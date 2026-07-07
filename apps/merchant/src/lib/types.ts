export interface MerchantJwtPayload {
  sub: string;
  email: string;
  iat?: number;
  exp?: number;
}

export interface MerchantProfile {
  id: string;
  email: string;
  name: string;
  status: string;
  trialEndsAt: number | null;
  createdAt: number;
}

export interface QrisConfigResponse {
  id: string;
  provider: string;
  qrisTemplate: string;
  isActive: boolean;
}

export interface BrandingResponse {
  logoUrl: string | null;
  primaryColor: string;
  customDomain: string | null;
}

export interface WebhookConfigResponse {
  webhookUrl: string | null;
  isActive: boolean;
}

export interface SubscriptionResponse {
  status: string;
  planName: string;
  startedAt: number | null;
  expiresAt: number | null;
}

export interface DashboardStatsResponse {
  totalTransactions: number;
  totalPaidAmount: number;
  pendingTransactions: number;
  activeApiKeys: number;
  currentSubscription: SubscriptionResponse | null;
}

export interface ApiErrorResponse {
  error: string;
  message: string;
}
