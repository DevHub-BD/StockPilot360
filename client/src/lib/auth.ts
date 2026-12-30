import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { jwt } from "better-auth/plugins";
import { AUTH_RATE_LIMITS } from "./auth-flow";
import { sendPasswordResetEmail } from "./password-reset-email";
import { prisma } from "./prisma";

const authBaseUrl = process.env.BETTER_AUTH_URL?.replace(/\/$/, "");

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),

  emailAndPassword: {
    enabled: true,
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await sendPasswordResetEmail(user.email, url);
    },
  },

  rateLimit: AUTH_RATE_LIMITS,

  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "VIEWER",
        input: false,
      },
      status: {
        type: "string",
        required: false,
        defaultValue: "ACTIVE",
        input: false,
      },
      organizationId: {
        type: "string",
        required: false,
        input: false,
      },
    },
  },

  plugins: [
    jwt({
      jwt: {
        issuer: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
        audience: "stockpilot360-api",
        expirationTime: "15m",
        definePayload: ({ user, session }) => ({
          ...user,
          sid: session.id,
        }),
      },
    }),
  ],

  trustedOrigins: [
    ...(authBaseUrl ? [authBaseUrl] : []),
  ],

  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: authBaseUrl,
});