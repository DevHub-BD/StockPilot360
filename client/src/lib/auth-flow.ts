export function loginDestination(
  role: string | undefined,
  organizationId: string | null | undefined,
) {
  if (role === "SUPER_ADMIN") return "/admin";
  if (!organizationId) return "/onboarding";
  return "/dashboard";
}

export function shouldRedirectOnboardingToDashboard(
  organizationId: string | null | undefined,
) {
  return Boolean(organizationId);
}

export function signInBlockCode(
  userStatus: string | undefined,
  organizationStatus: string | undefined,
) {
  if (userStatus && userStatus !== "ACTIVE") return "ACCOUNT_DISABLED";
  if (organizationStatus === "SUSPENDED") return "ORGANIZATION_SUSPENDED";
  return null;
}

export const AUTH_RATE_LIMITS = {
  enabled: true,
  window: 60,
  max: 100,
  customRules: {
    "/sign-in/email": { window: 60, max: 5 },
    "/request-password-reset": { window: 900, max: 5 },
    "/reset-password": { window: 900, max: 10 },
  },
} as const;
