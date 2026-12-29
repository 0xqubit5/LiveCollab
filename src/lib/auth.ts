import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { admin, bearer } from "better-auth/plugins";
import { getDatabase, getDbProvider } from "./db";

function normalizeOrigin(raw: string | undefined): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  try {
    return new URL(trimmed).origin;
  } catch {
    return undefined;
  }
}

function normalizeRailwayOrigin(domain: string | undefined): string | undefined {
  const trimmed = domain?.trim();
  if (!trimmed) return undefined;
  const candidate =
    trimmed.startsWith("http://") || trimmed.startsWith("https://")
      ? trimmed
      : `https://${trimmed}`;
  return normalizeOrigin(candidate);
}

export function resolveAuthBaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  return (
    normalizeOrigin(env.BETTER_AUTH_URL) ||
    normalizeOrigin(env.RENDER_EXTERNAL_URL) ||
    normalizeRailwayOrigin(env.RAILWAY_PUBLIC_DOMAIN) ||
    "http://localhost:3000"
  );
}

export function resolveTrustedOrigins(
  env: NodeJS.ProcessEnv = process.env,
  baseURL: string = resolveAuthBaseUrl(env)
): string[] {
  const origins = new Set<string>([baseURL]);

  const renderOrigin = normalizeOrigin(env.RENDER_EXTERNAL_URL);
  if (renderOrigin) origins.add(renderOrigin);

  const railwayOrigin = normalizeRailwayOrigin(env.RAILWAY_PUBLIC_DOMAIN);
  if (railwayOrigin) origins.add(railwayOrigin);

  if (env.NODE_ENV !== "production") {
    origins.add("http://localhost:*");
    origins.add("http://127.0.0.1:*");
  }

  for (const raw of (env.TRUSTED_ORIGINS || "").split(",")) {
    const trimmed = raw.trim();
    if (trimmed) origins.add(trimmed);
  }

  return Array.from(origins);
}

export function getConfiguredSocialProviders(
  env: NodeJS.ProcessEnv = process.env
) {
  return {
    google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    github: Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET),
  } as const;
}

function createAuthInstance() {
  const baseURL = resolveAuthBaseUrl(process.env);
  const social = getConfiguredSocialProviders(process.env);

  return betterAuth({
    database: getDatabase(),
    secret: process.env.BETTER_AUTH_SECRET,
    baseURL,
    trustedOrigins: resolveTrustedOrigins(process.env, baseURL),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 6,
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
      ...(social.google
        ? {
            google: {
              clientId: process.env.GOOGLE_CLIENT_ID!,
              clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
            },
          }
        : {}),
      ...(social.github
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
}

type AuthInstance = ReturnType<typeof createAuthInstance>;

const globalForAuth = globalThis as unknown as {
  liveCollabAuth?: AuthInstance;
  liveCollabAuthSchemaPromise?: Promise<void>;
};

export function getAuth(): AuthInstance {
  if (!globalForAuth.liveCollabAuth) {
    globalForAuth.liveCollabAuth = createAuthInstance();
  }
  return globalForAuth.liveCollabAuth;
}

export async function ensureAuthSchema(): Promise<void> {
  // Auto-migrate only the built-in SQLite dev DB; manage external Postgres schemas explicitly.
  if (getDbProvider() !== "sqlite") {
    return;
  }

  if (!globalForAuth.liveCollabAuthSchemaPromise) {
    globalForAuth.liveCollabAuthSchemaPromise = (async () => {
      const { getMigrations } = await import("better-auth/db/migration");
      const { runMigrations } = await getMigrations(getAuth().options);
      await runMigrations();
    })().catch((err) => {
      globalForAuth.liveCollabAuthSchemaPromise = undefined;
      throw err;
    });
  }

  await globalForAuth.liveCollabAuthSchemaPromise;
}
