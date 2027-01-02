import { PrismaNeon } from '@prisma/adapter-neon';
import { PrismaClient } from '@prisma/client';
import { getServerEnv } from '../env';

const globalForPrisma = globalThis as unknown as {
  ascendPrisma?: PrismaClient;
  ascendPrismaUrl?: string;
};

/**
 * Returns the lazy-initialized Prisma Client wired to Neon Serverless.
 * Reuses a single instance across hot-reloads and warm serverless invocations.
 */
export function getPrismaClient(): PrismaClient {
  const env = getServerEnv();
  if (!env.isDatabaseConfigured) {
    throw new Error(
      'Database is not configured. Populate DATABASE_URL and DIRECT_URL in .env first.'
    );
  }

  if (globalForPrisma.ascendPrisma && globalForPrisma.ascendPrismaUrl === env.databaseUrl) {
    return globalForPrisma.ascendPrisma;
  }

  const adapter = new PrismaNeon({ connectionString: env.databaseUrl });
  const client = new PrismaClient({
    adapter,
    log: env.isProduction ? ['error'] : ['warn', 'error'],
  });

  globalForPrisma.ascendPrisma = client;
  globalForPrisma.ascendPrismaUrl = env.databaseUrl;
  return client;
}

export interface DatabaseHealthResult {
  ok: boolean;
  configured: boolean;
  status: 'connected' | 'not_configured' | 'error';
  latencyMs?: number;
  error?: string;
}

/**
 * Runs a lightweight SELECT 1 probe against Postgres without leaking credentials.
 */
export async function checkDatabaseHealth(): Promise<DatabaseHealthResult> {
  const env = getServerEnv();
  if (!env.isDatabaseConfigured) {
    return {
      ok: true,
      configured: false,
      status: 'not_configured',
    };
  }

  const startedAt = Date.now();
  try {
    const prisma = getPrismaClient();
    await prisma.$queryRaw`SELECT 1`;
    return {
      ok: true,
      configured: true,
      status: 'connected',
      latencyMs: Date.now() - startedAt,
    };
  } catch {
    return {
      ok: false,
      configured: true,
      status: 'error',
      latencyMs: Date.now() - startedAt,
      error: 'Unable to reach PostgreSQL database.',
    };
  }
}

export async function disconnectPrisma(): Promise<void> {
  if (globalForPrisma.ascendPrisma) {
    await globalForPrisma.ascendPrisma.$disconnect();
    globalForPrisma.ascendPrisma = undefined;
    globalForPrisma.ascendPrismaUrl = undefined;
  }
}
