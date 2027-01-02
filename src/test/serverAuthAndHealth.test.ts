import { afterEach, describe, expect, it } from 'vitest';
import { createAscendApiApp } from '../server/app';
import { resetServerEnvCacheForTesting } from '../server/env';

describe('ASCEND API Phase A: health, private single-owner lock, and session guard', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    resetServerEnvCacheForTesting();
  });

  it('reports health cleanly when database is not configured without leaking secrets', async () => {
    process.env.DATABASE_URL = '';
    process.env.BETTER_AUTH_SECRET = 'test-secret-with-at-least-thirty-two-characters';
    resetServerEnvCacheForTesting();

    const app = createAscendApiApp({
      checkHealth: async () => ({
        ok: true,
        configured: false,
        status: 'not_configured',
      }),
    });

    const res = await app.request('/api/health');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      ok: true,
      service: 'ascend-api',
      database: {
        configured: false,
        status: 'not_configured',
      },
    });
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('returns 503 when configured database probe fails', async () => {
    const app = createAscendApiApp({
      checkHealth: async () => ({
        ok: false,
        configured: true,
        status: 'error',
        latencyMs: 12,
        error: 'Unable to reach PostgreSQL database.',
      }),
    });

    const res = await app.request('/api/health');
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.database.status).toBe('error');
  });

  it('blocks public sign-up endpoints with 403', async () => {
    const app = createAscendApiApp();

    const directRes = await app.request('/api/auth/sign-up', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'intruder@example.com', password: 'password123', name: 'X' }),
    });
    expect(directRes.status).toBe(403);

    const emailSignUpRes = await app.request('/api/auth/sign-up/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'intruder@example.com', password: 'password123', name: 'X' }),
    });
    expect(emailSignUpRes.status).toBe(403);
  });

  it('rejects unauthenticated requests to protected /api/me with 401', async () => {
    const app = createAscendApiApp({
      resolveSession: async () => null,
    });

    const res = await app.request('/api/me');
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toContain('Authentication required');
  });

  it('rejects signed-in non-owner users when OWNER_EMAIL is configured', async () => {
    process.env.OWNER_EMAIL = 'owner@ascend.local';
    resetServerEnvCacheForTesting();

    const app = createAscendApiApp({
      resolveSession: async () => ({
        user: { id: 'u2', email: 'stranger@example.com', name: 'Stranger' },
        session: { id: 's2', userId: 'u2', expiresAt: '2027-02-01T00:00:00.000Z' },
      }),
    });

    const res = await app.request('/api/me');
    expect(res.status).toBe(403);
  });

  it('allows the authenticated owner onto /api/me', async () => {
    process.env.OWNER_EMAIL = 'owner@ascend.local';
    resetServerEnvCacheForTesting();

    const app = createAscendApiApp({
      resolveSession: async () => ({
        user: { id: 'owner-1', email: 'owner@ascend.local', name: 'Hunter' },
        session: { id: 'sess-1', userId: 'owner-1', expiresAt: '2027-02-01T00:00:00.000Z' },
      }),
    });

    const res = await app.request('/api/me');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.user).toEqual({
      id: 'owner-1',
      email: 'owner@ascend.local',
      name: 'Hunter',
    });
    expect(body.session.id).toBe('sess-1');
  });

  it('delegates non-signup /api/auth/* requests to the configured auth handler', async () => {
    const app = createAscendApiApp({
      getAuthHandler: () => async () =>
        new Response(JSON.stringify({ session: null }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    });

    const res = await app.request('/api/auth/get-session');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ session: null });
  });
});
