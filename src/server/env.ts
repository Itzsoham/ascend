import 'dotenv/config';
import { z } from 'zod';

const ServerEnvSchema = z.object({
  DATABASE_URL: z.string().optional().default(''),
  DIRECT_URL: z.string().optional().default(''),
  BETTER_AUTH_SECRET: z.string().optional().default(''),
  BETTER_AUTH_URL: z.string().optional().default('http://localhost:5174'),
  OWNER_EMAIL: z.string().optional().default(''),
  OWNER_BOOTSTRAP_PASSWORD: z.string().optional().default(''),
  OWNER_DISPLAY_NAME: z.string().optional().default(''),
  NODE_ENV: z.string().optional().default('development'),
});

export interface ServerEnv {
  databaseUrl: string;
  directUrl: string;
  betterAuthSecret: string;
  betterAuthUrl: string;
  ownerEmail: string;
  ownerBootstrapPassword: string;
  ownerDisplayName: string;
  isProduction: boolean;
  isDatabaseConfigured: boolean;
}

let cachedEnv: ServerEnv | null = null;

/**
 * Loads server-only environment variables safely without leaking secrets.
 * Never import this module from client-side React code.
 */
export function getServerEnv(): ServerEnv {
  if (cachedEnv && process.env.NODE_ENV !== 'test') {
    return cachedEnv;
  }

  const parsed = ServerEnvSchema.parse(process.env);
  const isProduction = parsed.NODE_ENV === 'production';

  const secret =
    parsed.BETTER_AUTH_SECRET.trim() ||
    (!isProduction ? 'ascend-local-dev-secret-change-before-production-32chars' : '');

  if (isProduction && secret.length < 32) {
    throw new Error(
      'BETTER_AUTH_SECRET must be configured with at least 32 characters in production.'
    );
  }

  const rawAuthUrl = parsed.BETTER_AUTH_URL.trim();
  const vercelProdHost = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  const vercelPreviewHost = process.env.VERCEL_URL?.trim();
  const fallbackVercelUrl = vercelProdHost
    ? `https://${vercelProdHost}`
    : vercelPreviewHost
      ? `https://${vercelPreviewHost}`
      : '';
  const resolvedAuthUrl =
    isProduction && (!rawAuthUrl || rawAuthUrl.startsWith('http://localhost')) && fallbackVercelUrl
      ? fallbackVercelUrl
      : rawAuthUrl || 'http://localhost:5174';

  cachedEnv = {
    databaseUrl: parsed.DATABASE_URL.trim(),
    directUrl: parsed.DIRECT_URL.trim(),
    betterAuthSecret: secret,
    betterAuthUrl: resolvedAuthUrl,
    ownerEmail: parsed.OWNER_EMAIL.trim().toLowerCase(),
    ownerBootstrapPassword: parsed.OWNER_BOOTSTRAP_PASSWORD,
    ownerDisplayName: parsed.OWNER_DISPLAY_NAME.trim(),
    isProduction,
    isDatabaseConfigured: parsed.DATABASE_URL.trim().length > 0,
  };

  return cachedEnv;
}

export function resetServerEnvCacheForTesting(): void {
  cachedEnv = null;
}
