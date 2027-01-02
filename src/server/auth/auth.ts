import type { PrismaClient } from '@prisma/client';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { betterAuth } from 'better-auth/minimal';
import { getPrismaClient } from '../db/prisma';
import { getServerEnv } from '../env';

function buildTrustedOrigins(baseUrl: string, isProduction: boolean): string[] {
  const origins = new Set<string>([baseUrl]);

  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    origins.add(`https://${vercelUrl}`);
  }

  const vercelProdUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProdUrl) {
    origins.add(`https://${vercelProdUrl}`);
  }

  const vercelBranchUrl = process.env.VERCEL_BRANCH_URL?.trim();
  if (vercelBranchUrl) {
    origins.add(`https://${vercelBranchUrl}`);
  }

  if (!isProduction) {
    origins.add('http://localhost:5173');
    origins.add('http://localhost:5174');
    origins.add('http://127.0.0.1:5173');
    origins.add('http://127.0.0.1:5174');
  }

  return Array.from(origins);
}

export function createAuthInstance(prismaClient?: PrismaClient) {
  const env = getServerEnv();
  const db = prismaClient ?? getPrismaClient();

  return betterAuth({
    appName: 'ASCEND',
    basePath: '/api/auth',
    baseURL: env.betterAuthUrl,
    secret: env.betterAuthSecret,
    trustedOrigins: buildTrustedOrigins(env.betterAuthUrl, env.isProduction),
    database: prismaAdapter(db, {
      provider: 'postgresql',
    }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30, // 30 days
      updateAge: 60 * 60 * 24, // refresh daily
      cookieCache: {
        enabled: true,
        maxAge: 60 * 5,
      },
    },
    rateLimit: {
      enabled: env.isProduction,
      window: 60,
      max: 30,
    },
    advanced: {
      cookiePrefix: 'ascend_auth',
      useSecureCookies: env.isProduction,
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
      },
    },
  });
}

export type AscendAuth = ReturnType<typeof createAuthInstance>;

const globalForAuth = globalThis as unknown as {
  ascendAuth?: AscendAuth;
};

export function getAuth(): AscendAuth {
  if (!globalForAuth.ascendAuth) {
    globalForAuth.ascendAuth = createAuthInstance();
  }
  return globalForAuth.ascendAuth;
}

export function resetAuthCacheForTesting(): void {
  globalForAuth.ascendAuth = undefined;
}
