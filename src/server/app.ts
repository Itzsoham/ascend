import { Hono } from 'hono';
import { getAuth } from './auth/auth';
import {
  createOwnerAuthMiddleware,
  defaultSessionResolver,
  type AscendApiVariables,
  type SessionResolver,
} from './auth/middleware';
import { checkDatabaseHealth, type DatabaseHealthResult } from './db/prisma';
import { PrismaCloudDataStore } from './db/prismaStore';
import type { CloudDataStore } from './db/txContext';
import { ApiError } from './lib/errors';
import { createCoreRoutes } from './routes/coreRoutes';
import { createExpandedRoutes } from './routes/expandedRoutes';

export interface ApiAppDependencies {
  resolveSession?: SessionResolver;
  getAuthHandler?: () => (request: Request) => Promise<Response>;
  checkHealth?: () => Promise<DatabaseHealthResult>;
  store?: CloudDataStore;
}

/**
 * Creates the Hono API application for ASCEND Private Cloud.
 * Accepts optional dependency overrides so route handlers can be unit-tested in-memory.
 */
export function createAscendApiApp(deps: ApiAppDependencies = {}) {
  const app = new Hono<{ Variables: AscendApiVariables }>().basePath('/api');

  const resolveSession = deps.resolveSession ?? defaultSessionResolver;
  const checkHealth = deps.checkHealth ?? checkDatabaseHealth;
  const store = deps.store ?? new PrismaCloudDataStore();
  const requireOwnerSession = createOwnerAuthMiddleware(resolveSession);

  app.use('*', async (c, next) => {
    await next();
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Frame-Options', 'DENY');
    c.header('Referrer-Policy', 'same-origin');
    c.header('Cache-Control', 'no-store');
  });

  app.get('/health', async (c) => {
    const dbHealth = await checkHealth();
    const status = dbHealth.ok ? 200 : 503;

    return c.json(
      {
        ok: dbHealth.ok,
        service: 'ascend-api',
        database: dbHealth,
        timestamp: new Date().toISOString(),
      },
      status
    );
  });

  // Explicit single-owner lock: disable public registration endpoints before reaching Better Auth.
  app.all('/auth/sign-up', (c) =>
    c.json(
      {
        error: 'Public registration is disabled. This ASCEND instance is private single-owner.',
      },
      403
    )
  );
  app.all('/auth/sign-up/*', (c) =>
    c.json(
      {
        error: 'Public registration is disabled. This ASCEND instance is private single-owner.',
      },
      403
    )
  );

  app.all('/auth/*', async (c) => {
    const handler = deps.getAuthHandler ? deps.getAuthHandler() : getAuth().handler;
    return handler(c.req.raw);
  });

  // Protect all domain API routes with authenticated single-owner session check.
  app.use('/me', requireOwnerSession);
  app.get('/me', (c) => {
    const authUser = c.get('authUser');
    const authSession = c.get('authSession');

    return c.json({
      user: {
        id: authUser.id,
        email: authUser.email,
        name: authUser.name,
      },
      session: {
        id: authSession.id,
        expiresAt: authSession.expiresAt,
      },
    });
  });

  const coreRoutes = createCoreRoutes(store);
  const expandedRoutes = createExpandedRoutes(store);
  app.use('/*', async (c, next) => {
    // `/health` and `/auth/*` returned earlier; require owner session on all remaining `/api/*` endpoints.
    return requireOwnerSession(c, next);
  });
  app.route('/', coreRoutes);
  app.route('/', expandedRoutes);

  app.notFound((c) => c.json({ error: 'API endpoint not found.' }, 404));

  app.onError((error, c) => {
    if (error instanceof ApiError) {
      return c.json(
        {
          error: error.message,
          code: error.code,
          details: error.details,
        },
        error.status as 400 | 401 | 403 | 404 | 409 | 500
      );
    }

    console.error('[ASCEND API Error]', error instanceof Error ? error.message : 'Unknown error');
    return c.json({ error: 'Internal server error.' }, 500);
  });

  return app;
}

const globalForApi = globalThis as unknown as {
  ascendApiApp?: ReturnType<typeof createAscendApiApp>;
};

export function getApiApp() {
  if (!globalForApi.ascendApiApp) {
    globalForApi.ascendApiApp = createAscendApiApp();
  }
  return globalForApi.ascendApiApp;
}
