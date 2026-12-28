import { apiClient } from "./client";

export interface SubscriptionInfo {
  organizationName: string;
  plan: string;
  status: string;
  trialEndsAt: string | null;
  trialDaysLeft: number | null;
  expired: boolean;
  canManageSubscription: boolean;
  message: string | null;
}

export function getSubscription() {
  return apiClient<SubscriptionInfo>("/api/subscription");
}
