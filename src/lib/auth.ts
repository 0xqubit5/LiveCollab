import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { admin, bearer } from "better-auth/plugins";
import { getDbPool } from "./db";

const baseURL = process.env.BETTER_AUTH_URL || "http://localhost:3000";

const extraTrustedOrigins = (process.env.TRUSTED_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const devLocalOrigins =
  process.env.NODE_ENV !== "production"
    ? ["http://localhost:*", "http://127.0.0.1:*"]
    : [];

const isGoogleConfigured = Boolean(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
);

const isGitHubConfigured = Boolean(
  process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET
);

export const configuredSocialProviders = {
  google: isGoogleConfigured,
  github: isGitHubConfigured,
} as const;

export const auth = betterAuth({
  database: getDbPool(),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL,
  trustedOrigins: [baseURL, ...devLocalOrigins, ...extraTrustedOrigins],
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    sendResetPassword: async ({ user, url }) => {
      // Email provider is mocked for development. Replace with Resend/SMTP in production.
      if (process.env.NODE_ENV !== "production") {
        console.log(
          `\n[Better Auth] Password reset requested for ${user.email}\n` +
            `[Better Auth] Reset link: ${url}\n`
        );
      }
    },
  },
  socialProviders: {
    ...(isGoogleConfigured
      ? {
          google: {
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
          },
        }
      : {}),
    ...(isGitHubConfigured
      ? {
          github: {
            clientId: process.env.GITHUB_CLIENT_ID!,
            clientSecret: process.env.GITHUB_CLIENT_SECRET!,
          },
        }
      : {}),
  },
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: ["google", "github"],
    },
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
  },
  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production",
  },
  plugins: [
    admin(),
    bearer(),
    // nextCookies() must stay last so Server Components/Actions receive Set-Cookie headers.
    nextCookies(),
  ],
});
